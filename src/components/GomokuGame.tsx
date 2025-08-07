
import React, { useEffect, useRef, useState } from 'react'
import rough from 'roughjs'
import { RoughCanvas } from 'roughjs/bin/canvas'

type CellState = 0 | 1 | 2 // 0: 空, 1: 黑子, 2: 白子
type GameMode = 'pvp' | 'pve'
type GameState = 'menu' | 'playing' | 'finished'

interface LastMove {
  row: number
  col: number
  player: CellState
}

interface WinningLine {
  positions: Array<{ row: number; col: number }>
}

interface GameBoard {
  board: CellState[][]
  currentPlayer: 1 | 2
  winner: CellState
  mode: GameMode
  state: GameState
  lastMove: LastMove | null
  winningLine: WinningLine | null
  playerColor: 1 | 2 // 玩家的棋子颜色（1=黑子，2=白子）
}

// 棋型枚举
enum PatternType {
  WIN5 = 'WIN5',           // 五连珠
  ALIVE4 = 'ALIVE4',       // 活四
  DIE4 = 'DIE4',           // 死四
  LOWDIE4 = 'LOWDIE4',     // 低级死四
  ALIVE3 = 'ALIVE3',       // 活三
  DIE3 = 'DIE3',           // 死三
  TIAO3 = 'TIAO3',         // 跳活三
  ALIVE2 = 'ALIVE2',       // 活二
  LOWALIVE2 = 'LOWALIVE2', // 低级活二
  DIE2 = 'DIE2',           // 死二
  NOTHREAT = 'NOTHREAT'    // 无威胁
}

// 威胁等级
enum ThreatLevel {
  LevelOne = 100000,      // 赢5
  LevelTwo = 10000,       // 活4 双死4 死4活3
  LevelThree = 5000,      // 双活3
  LevelFour = 1000,       // 死3活3
  LevelFive = 500,        // 高级死4
  LevelSix = 400,         // 低级死4
  LevelSeven = 100,       // 单活3
  LevelEight = 90,        // 跳活3
  LevelNine = 50,         // 双活2
  LevelTen = 10,          // 活2
  LevelEleven = 9,        // 低级活2
  LevelTwelve = 5,        // 死3
  LevelThirteen = 2,      // 死2
  LevelFourteen = 1       // 没有威胁
}

// 棋型统计
interface PatternSituation {
  win5: number
  alive4: number
  die4: number
  lowdie4: number
  alive3: number
  die3: number
  tiao3: number
  alive2: number
  lowalive2: number
  die2: number
}

const BOARD_SIZE = 15
const CELL_SIZE = 40  // 从35增加到40，让棋盘更大
const CANVAS_WIDTH = 1000
const CANVAS_HEIGHT = 700

// 计算边距，确保上、左、下三边等距
const BOARD_WIDTH = CELL_SIZE * (BOARD_SIZE - 1)
const BOARD_HEIGHT = CELL_SIZE * (BOARD_SIZE - 1)
const UNIFORM_PADDING = 90  // 统一的边距，比原来的80稍大
const BOARD_START_X = UNIFORM_PADDING
const BOARD_START_Y = (CANVAS_HEIGHT - BOARD_HEIGHT) / 2

// 游戏标题列表
const GAME_TITLES = [
  '没睡醒的魔法师瞎画的五子棋',
  '圣光荣耀与巨龙咆哮的史诗的五子棋',
  '勇者打魔王前摸鱼时玩的五子棋',
  '没有美工没有音效的凑合着玩的五子棋',
  '上古卷轴里失传已久的禁忌的五子棋',
  '朴实无华且枯燥的平平无奇的五子棋'
]

const GomokuGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const roughCanvasRef = useRef<RoughCanvas | null>(null)
  
  const [game, setGame] = useState<GameBoard>({
    board: Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0)),
    currentPlayer: 1,
    winner: 0,
    mode: 'pvp',
    state: 'menu',
    lastMove: null,
    winningLine: null,
    playerColor: 1 // 默认玩家是黑子
  })

  // 初始化canvas和rough
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    roughCanvasRef.current = rough.canvas(canvas)
    drawGame()
  }, [game])

  // 单个方向的棋型判断
  const analyzeDirection = (
    board: CellState[][],
    row: number,
    col: number,
    dx: number,
    dy: number,
    player: CellState
  ): PatternType => {
    const opponent = player === 1 ? 2 : 1
    const NOTHING = 0
    
    // 找到连续棋子的左右边界
    let left = 0, right = 0
    let count = 1 // 包含当前位置
    
    // 向左扩展
    for (let i = 1; i < 5; i++) {
      const newRow = row - dx * i
      const newCol = col - dy * i
      if (newRow < 0 || newRow >= BOARD_SIZE || newCol < 0 || newCol >= BOARD_SIZE) break
      if (board[newRow][newCol] !== player) break
      count++
      left = i
    }
    
    // 向右扩展
    for (let i = 1; i < 5; i++) {
      const newRow = row + dx * i
      const newCol = col + dy * i
      if (newRow < 0 || newRow >= BOARD_SIZE || newCol < 0 || newCol >= BOARD_SIZE) break
      if (board[newRow][newCol] !== player) break
      count++
      right = i
    }

    // 获取边界位置的棋子颜色
    const getColor = (r: number, c: number): CellState => {
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return opponent // 边界视为对手棋子
      return board[r][c]
    }
    
    const colorLeft = getColor(row - dx * (left + 1), col - dy * (left + 1))
    const colorRight = getColor(row + dx * (right + 1), col + dy * (right + 1))

    // 五连珠
    if (count >= 5) return PatternType.WIN5

    // 四连
    if (count === 4) {
      if (colorLeft === NOTHING && colorRight === NOTHING) return PatternType.ALIVE4
      if (colorLeft === opponent && colorRight === opponent) return PatternType.NOTHREAT
      if (colorLeft === NOTHING || colorRight === NOTHING) return PatternType.DIE4
    }

    // 三连
    if (count === 3) {
      const colorLeft1 = getColor(row - dx * (left + 2), col - dy * (left + 2))
      const colorRight1 = getColor(row + dx * (right + 2), col + dy * (right + 2))

      if (colorLeft === NOTHING && colorRight === NOTHING) {
        if (colorLeft1 === opponent && colorRight1 === opponent) return PatternType.DIE3
        if (colorLeft1 === player || colorRight1 === player) return PatternType.LOWDIE4
        if (colorLeft1 === NOTHING || colorRight1 === NOTHING) return PatternType.ALIVE3
      }
      else if (colorLeft === opponent && colorRight === opponent) {
        return PatternType.NOTHREAT
      }
      else if (colorLeft === NOTHING || colorRight === NOTHING) {
        if (colorLeft === opponent) {
          if (colorRight1 === opponent) return PatternType.NOTHREAT
          if (colorRight1 === NOTHING) return PatternType.DIE3
          if (colorRight1 === player) return PatternType.LOWDIE4
        }
        if (colorRight === opponent) {
          if (colorLeft1 === opponent) return PatternType.NOTHREAT
          if (colorLeft1 === NOTHING) return PatternType.DIE3
          if (colorLeft1 === player) return PatternType.LOWDIE4
        }
      }
    }

    // 二连
    if (count === 2) {
      const colorLeft1 = getColor(row - dx * (left + 2), col - dy * (left + 2))
      const colorRight1 = getColor(row + dx * (right + 2), col + dy * (right + 2))
      const colorLeft2 = getColor(row - dx * (left + 3), col - dy * (left + 3))
      const colorRight2 = getColor(row + dx * (right + 3), col + dy * (right + 3))

      if (colorLeft === NOTHING && colorRight === NOTHING) {
        if ((colorRight1 === NOTHING && colorRight2 === player) ||
            (colorLeft1 === NOTHING && colorLeft2 === player)) return PatternType.DIE3
        if (colorLeft1 === NOTHING && colorRight1 === NOTHING) return PatternType.ALIVE2
        if ((colorRight1 === player && colorRight2 === opponent) ||
            (colorLeft1 === player && colorLeft2 === opponent)) return PatternType.DIE3
        if ((colorRight1 === player && colorRight2 === player) ||
            (colorLeft1 === player && colorLeft2 === player)) return PatternType.LOWDIE4
        if ((colorRight1 === player && colorRight2 === NOTHING) ||
            (colorLeft1 === player && colorLeft2 === NOTHING)) return PatternType.TIAO3
      }
      else if (colorLeft === opponent && colorRight === opponent) {
        return PatternType.NOTHREAT
      }
      else if (colorLeft === NOTHING || colorRight === NOTHING) {
        if (colorLeft === opponent) {
          if (colorRight1 === opponent || colorRight2 === opponent) return PatternType.NOTHREAT
          if (colorRight1 === NOTHING && colorRight2 === NOTHING) return PatternType.DIE2
          if (colorRight1 === player && colorRight2 === player) return PatternType.LOWDIE4
          if (colorRight1 === player || colorRight2 === player) return PatternType.DIE3
        }
        if (colorRight === opponent) {
          if (colorLeft1 === opponent || colorLeft2 === opponent) return PatternType.NOTHREAT
          if (colorLeft1 === NOTHING && colorLeft2 === NOTHING) return PatternType.DIE2
          if (colorLeft1 === player && colorLeft2 === player) return PatternType.LOWDIE4
          if (colorLeft1 === player || colorLeft2 === player) return PatternType.DIE3
        }
      }
    }

    // 一连
    if (count === 1) {
      const colorLeft1 = getColor(row - dx * (left + 2), col - dy * (left + 2))
      const colorRight1 = getColor(row + dx * (right + 2), col + dy * (right + 2))
      const colorLeft2 = getColor(row - dx * (left + 3), col - dy * (left + 3))
      const colorRight2 = getColor(row + dx * (right + 3), col + dy * (right + 3))
      const colorLeft3 = getColor(row - dx * (left + 4), col - dy * (left + 4))
      const colorRight3 = getColor(row + dx * (right + 4), col + dy * (right + 4))

      // 检查各种一连的情况
      if (colorLeft === NOTHING && colorLeft1 === player && 
          colorLeft2 === player && colorLeft3 === player) return PatternType.LOWDIE4
      if (colorRight === NOTHING && colorRight1 === player && 
          colorRight2 === player && colorRight3 === player) return PatternType.LOWDIE4

      if (colorLeft === NOTHING && colorLeft1 === player && 
          colorLeft2 === player && colorLeft3 === NOTHING && colorRight === NOTHING) return PatternType.TIAO3
      if (colorRight === NOTHING && colorRight1 === player &&
          colorRight2 === player && colorRight3 === NOTHING && colorLeft === NOTHING) return PatternType.TIAO3

      if (colorLeft === NOTHING && colorLeft1 === player &&
          colorLeft2 === player && colorLeft3 === opponent && colorRight === NOTHING) return PatternType.DIE3
      if (colorRight === NOTHING && colorRight1 === player &&
          colorRight2 === player && colorRight3 === opponent && colorLeft === NOTHING) return PatternType.DIE3

      if (colorLeft === NOTHING && colorLeft1 === NOTHING &&
          colorLeft2 === player && colorLeft3 === player) return PatternType.DIE3
      if (colorRight === NOTHING && colorRight1 === NOTHING &&
          colorRight2 === player && colorRight3 === player) return PatternType.DIE3

      if (colorLeft === NOTHING && colorLeft1 === player &&
          colorLeft2 === NOTHING && colorLeft3 === player) return PatternType.DIE3
      if (colorRight === NOTHING && colorRight1 === player &&
          colorRight2 === NOTHING && colorRight3 === player) return PatternType.DIE3

      if (colorLeft === NOTHING && colorLeft1 === player &&
          colorLeft2 === NOTHING && colorLeft3 === NOTHING && colorRight === NOTHING) return PatternType.LOWALIVE2
      if (colorRight === NOTHING && colorRight1 === player &&
          colorRight2 === NOTHING && colorRight3 === NOTHING && colorLeft === NOTHING) return PatternType.LOWALIVE2

      if (colorLeft === NOTHING && colorLeft1 === NOTHING &&
          colorLeft2 === player && colorLeft3 === NOTHING && colorRight === NOTHING) return PatternType.LOWALIVE2
      if (colorRight === NOTHING && colorRight1 === NOTHING &&
          colorRight2 === player && colorRight3 === NOTHING && colorLeft === NOTHING) return PatternType.LOWALIVE2
    }

    return PatternType.NOTHREAT
  }

  // 分析位置的所有棋型
  const analyzePosition = (board: CellState[][], row: number, col: number, player: CellState): PatternSituation => {
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]] // 水平、垂直、主对角、副对角
    const situation: PatternSituation = {
      win5: 0, alive4: 0, die4: 0, lowdie4: 0, alive3: 0,
      die3: 0, tiao3: 0, alive2: 0, lowalive2: 0, die2: 0
    }

    for (const [dx, dy] of directions) {
      const pattern = analyzeDirection(board, row, col, dx, dy, player)
      
      switch (pattern) {
        case PatternType.WIN5: situation.win5++; break
        case PatternType.ALIVE4: situation.alive4++; break
        case PatternType.DIE4: situation.die4++; break
        case PatternType.LOWDIE4: situation.lowdie4++; break
        case PatternType.ALIVE3: situation.alive3++; break
        case PatternType.DIE3: situation.die3++; break
        case PatternType.TIAO3: situation.tiao3++; break
        case PatternType.ALIVE2: situation.alive2++; break
        case PatternType.LOWALIVE2: situation.lowalive2++; break
        case PatternType.DIE2: situation.die2++; break
      }
    }

    return situation
  }

  // 综合评分
  const evaluatePosition = (board: CellState[][], row: number, col: number, player: CellState): number => {
    // 临时下棋
    const newBoard = board.map(r => [...r])
    newBoard[row][col] = player
    
    const situation = analyzePosition(newBoard, row, col, player)
    const { win5, alive4, die4, lowdie4, alive3, die3, tiao3, alive2, lowalive2, die2 } = situation

    // 按照C++代码的威胁等级评分
    if (win5 >= 1) return ThreatLevel.LevelOne
    if (alive4 >= 1 || die4 >= 2 || (die4 >= 1 && alive3 >= 1)) return ThreatLevel.LevelTwo
    if (alive3 >= 2) return ThreatLevel.LevelThree
    if (die3 >= 1 && alive3 >= 1) return ThreatLevel.LevelFour
    if (die4 >= 1) return ThreatLevel.LevelFive
    if (lowdie4 >= 1) return ThreatLevel.LevelSix
    if (alive3 >= 1) return ThreatLevel.LevelSeven
    if (tiao3 >= 1) return ThreatLevel.LevelEight
    if (alive2 >= 2) return ThreatLevel.LevelNine
    if (alive2 >= 1) return ThreatLevel.LevelTen
    if (lowalive2 >= 1) return ThreatLevel.LevelEleven
    if (die3 >= 1) return ThreatLevel.LevelTwelve
    if (die2 >= 1) return ThreatLevel.LevelThirteen

    return ThreatLevel.LevelFourteen
  }

  // AI下棋逻辑 - 重构为一次性状态更新
  const aiMove = () => {
    // 延迟500ms后执行AI逻辑，一次性完成所有状态更新
    setTimeout(() => {
      setGame(currentGame => {
        // 验证当前游戏状态
        if (currentGame.winner !== 0 || currentGame.mode !== 'pve') {
          return currentGame
        }

        // 确定AI的颜色
        const aiColor = currentGame.playerColor === 1 ? 2 : 1
        
        // 验证当前轮到AI
        if (currentGame.currentPlayer !== aiColor) {
          return currentGame
        }

        const newBoard = currentGame.board.map(row => [...row])
        
        // 检查是否是AI执黑的第一步（棋盘为空且AI是黑子）
        const isEmpty = newBoard.every(row => row.every(cell => cell === 0))
        if (isEmpty && aiColor === 1) {
          // AI执黑首着天元
          const centerRow = Math.floor(BOARD_SIZE / 2)
          const centerCol = Math.floor(BOARD_SIZE / 2)
          newBoard[centerRow][centerCol] = 1
          
          const winResult = checkWinner(newBoard, centerRow, centerCol, 1)
          
          return {
            ...currentGame,
            board: newBoard,
            currentPlayer: currentGame.playerColor, // 切换到玩家
            winner: winResult.winner,
            winningLine: winResult.winningLine,
            state: winResult.winner ? 'finished' : 'playing',
            lastMove: { row: centerRow, col: centerCol, player: 1 }
          }
        }
        
        // 普通AI逻辑 - 使用与C++一致的攻守决策
        interface Candidate { row: number; col: number; my: number; his: number }
        const myCandidates: Candidate[] = []
        const hisCandidates: Candidate[] = []
        let myMax = -Infinity
        let hisMax = -Infinity

        for (let row = 0; row < BOARD_SIZE; row++) {
          for (let col = 0; col < BOARD_SIZE; col++) {
            if (newBoard[row][col] === 0) {
              const myScore = evaluatePosition(newBoard, row, col, aiColor)
              const hisScore = evaluatePosition(newBoard, row, col, currentGame.playerColor)

              // 更新己方最大分及候选
              if (myScore > myMax) {
                myMax = myScore
                myCandidates.length = 0
              }
              if (myScore === myMax) {
                myCandidates.push({ row, col, my: myScore, his: hisScore })
              }

              // 更新对方最大分及候选
              if (hisScore > hisMax) {
                hisMax = hisScore
                hisCandidates.length = 0
              }
              if (hisScore === hisMax) {
                hisCandidates.push({ row, col, my: myScore, his: hisScore })
              }
            }
          }
        }

        let targetRow: number | null = null
        let targetCol: number | null = null

        if (myMax >= hisMax) {
          // 进攻：从 myCandidates 中挑选 his 分最高的点，如有多个则随机
          let bestHis = -Infinity
          myCandidates.forEach(c => {
            if (c.his > bestHis) bestHis = c.his
          })
          const bestChoices = myCandidates.filter(c => c.his === bestHis)
          const choice = bestChoices[Math.floor(Math.random() * bestChoices.length)]
          targetRow = choice.row
          targetCol = choice.col
        } else {
          // 防守：从 hisCandidates 中挑选 my 分最高的点，如有多个则随机
          let bestMy = -Infinity
          hisCandidates.forEach(c => {
            if (c.my > bestMy) bestMy = c.my
          })
          const bestChoices = hisCandidates.filter(c => c.my === bestMy)
          const choice = bestChoices[Math.floor(Math.random() * bestChoices.length)]
          targetRow = choice.row
          targetCol = choice.col
        }

        if (targetRow !== null && targetCol !== null) {
          const row = targetRow
          const col = targetCol
          newBoard[row][col] = aiColor

          const winResult = checkWinner(newBoard, row, col, aiColor)

          return {
            ...currentGame,
            board: newBoard,
            currentPlayer: currentGame.playerColor, // 切换到玩家
            winner: winResult.winner,
            winningLine: winResult.winningLine,
            state: winResult.winner ? 'finished' : 'playing',
            lastMove: { row, col, player: aiColor }
          }
        }
        
        return currentGame
      })
    }, 500)
  }

  // 检查胜负并返回获胜线
  const checkWinner = (board: CellState[][], row: number, col: number, player: CellState): { winner: CellState, winningLine: WinningLine | null } => {
    const directions = [
      [0, 1], [1, 0], [1, 1], [1, -1]
    ]

    for (const [dx, dy] of directions) {
      const positions: Array<{ row: number; col: number }> = [{ row, col }]
      
      // 向一个方向扩展
      for (let i = 1; i < 5; i++) {
        const newRow = row + dx * i
        const newCol = col + dy * i
        if (newRow < 0 || newRow >= BOARD_SIZE || newCol < 0 || newCol >= BOARD_SIZE) break
        if (board[newRow][newCol] !== player) break
        positions.push({ row: newRow, col: newCol })
      }

      // 向相反方向扩展
      for (let i = 1; i < 5; i++) {
        const newRow = row - dx * i
        const newCol = col - dy * i
        if (newRow < 0 || newRow >= BOARD_SIZE || newCol < 0 || newCol >= BOARD_SIZE) break
        if (board[newRow][newCol] !== player) break
        positions.unshift({ row: newRow, col: newCol })
      }

      if (positions.length >= 5) {
        // 只返回前5个棋子的位置
        return {
          winner: player,
          winningLine: { positions: positions.slice(0, 5) }
        }
      }
    }

    return { winner: 0, winningLine: null }
  }

  // 判断是否为AI思考状态
  const isAiThinking = (): boolean => {
    if (game.mode !== 'pve' || game.state !== 'playing' || game.winner !== 0) return false
    
    const aiColor = game.playerColor === 1 ? 2 : 1
    return game.currentPlayer === aiColor
  }

  // 绘制游戏界面
  const drawGame = () => {
    const canvas = canvasRef.current
    const rc = roughCanvasRef.current
    if (!canvas || !rc) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (game.state === 'menu') {
      drawMenu()
    } else {
      drawBoard()
      drawPieces()
      drawUI()
    }
  }

  // 绘制主菜单
  const drawMenu = () => {
    const canvas = canvasRef.current
    const rc = roughCanvasRef.current
    if (!canvas || !rc) return

    const centerX = canvas.width / 2
    const centerY = canvas.height / 2

    // 随机选择游戏标题
    const randomTitle = GAME_TITLES[Math.floor(Math.random() * GAME_TITLES.length)]
    
    // 设置document.title
    document.title = randomTitle

    const ctx = canvas.getContext('2d')!
    ctx.font = 'bold 42px "ZCOOL KuaiLe", sans-serif'
    ctx.fillStyle = '#8B4513'
    ctx.textAlign = 'center'
    ctx.fillText(randomTitle, centerX, centerY - 120)

    drawHandDrawnButton(centerX - 120, centerY - 30, 240, 60, '双人对战', '#4A5568')
    drawHandDrawnButton(centerX - 120, centerY + 50, 240, 60, '人机对战', '#2D3748')
  }

  // 绘制手绘风格按钮
  const drawHandDrawnButton = (x: number, y: number, width: number, height: number, text: string, color: string) => {
    const rc = roughCanvasRef.current
    if (!rc) return

    rc.rectangle(x, y, width, height, {
      fill: '#F7FAFC',
      fillStyle: 'solid',
      stroke: color,
      strokeWidth: 2,
      roughness: 1.2
    })

    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) {
      ctx.font = '22px "ZCOOL KuaiLe", sans-serif'
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      ctx.fillText(text, x + width / 2, y + height / 2 + 8)
    }
  }

  // 绘制棋盘
  const drawBoard = () => {
    const rc = roughCanvasRef.current
    if (!rc) return

    // 使用新的统一边距和尺寸
    rc.rectangle(BOARD_START_X - 25, BOARD_START_Y - 25, BOARD_WIDTH + 50, BOARD_HEIGHT + 50, {
      fill: '#DEB887',
      fillStyle: 'solid',
      stroke: '#8B4513',
      strokeWidth: 4,
      roughness: 1.5
    })

    for (let i = 0; i < BOARD_SIZE; i++) {
      rc.line(
        BOARD_START_X + i * CELL_SIZE,
        BOARD_START_Y,
        BOARD_START_X + i * CELL_SIZE,
        BOARD_START_Y + BOARD_HEIGHT,
        { stroke: '#8B4513', strokeWidth: 1.5, roughness: 0.8 }
      )
      
      rc.line(
        BOARD_START_X,
        BOARD_START_Y + i * CELL_SIZE,
        BOARD_START_X + BOARD_WIDTH,
        BOARD_START_Y + i * CELL_SIZE,
        { stroke: '#8B4513', strokeWidth: 1.5, roughness: 0.8 }
      )
    }

    const starPoints = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]]
    starPoints.forEach(([x, y]) => {
      rc.circle(BOARD_START_X + x * CELL_SIZE, BOARD_START_Y + y * CELL_SIZE, 6, {
        fill: '#8B4513',
        fillStyle: 'solid',
        stroke: '#8B4513',
        roughness: 1.2
      })
    })
  }

  // 检查位置是否为获胜棋子
  const isWinningPiece = (row: number, col: number): boolean => {
    if (!game.winningLine) return false
    return game.winningLine.positions.some(pos => pos.row === row && pos.col === col)
  }

  // 绘制棋子
  const drawPieces = () => {
    const rc = roughCanvasRef.current
    if (!rc) return

    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        const piece = game.board[row][col]
        if (piece !== 0) {
          const x = BOARD_START_X + col * CELL_SIZE
          const y = BOARD_START_Y + row * CELL_SIZE
          
          // 检查是否是最后一步棋
          const isLastMove = game.lastMove && 
                           game.lastMove.row === row && 
                           game.lastMove.col === col
          
          // 检查是否是获胜棋子
          const isWinning = isWinningPiece(row, col)
          
          if (piece === 1) {
            // 黑子
            rc.circle(x, y, 32, {
              fill: '#2D3748',
              fillStyle: 'solid',
              stroke: '#1A202C',
              strokeWidth: 2,
              roughness: 1.3
            })
            
            // 高亮标记：获胜棋子优先于最后一步
            if (isWinning) {
              // 获胜棋子使用红色高亮
              rc.circle(x, y, 32, {
                fill: '#E53E3E80',
                stroke: 'none',
                hachureGap: 4,
                roughness: 1.3
              })
            } else if (isLastMove) {
              // 最后一步使用淡色高亮
              rc.circle(x, y, 32, {
                fill: '#F7FAFC80',
                stroke: 'none',
                hachureGap: 5,
                roughness: 1.3
              })
            }
          } else {
            // 白子
            rc.circle(x, y, 32, {
              fill: '#F7FAFC',
              fillStyle: 'solid',
              stroke: '#4A5568',
              strokeWidth: 2,
              roughness: 1.3
            })
            
            // 高亮标记：获胜棋子优先于最后一步
            if (isWinning) {
              // 获胜棋子使用红色高亮
              rc.circle(x, y, 32, {
                fill: '#E53E3E80',
                stroke: 'none',
                hachureGap: 4,
                roughness: 1.3
              })
            } else if (isLastMove) {
              // 最后一步使用深色高亮
              rc.circle(x, y, 32, {
                fill: '#2D374880',
                stroke: 'none',
                hachureGap: 5,
                roughness: 1.3,
              })
            }
          }
        }
      }
    }
  }

  // 绘制UI界面
  const drawUI = () => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')!
    // 右侧面板位置调整，基于新的棋盘尺寸
    const rightPanelX = BOARD_START_X + BOARD_WIDTH + 80
    const uiStartY = (CANVAS_HEIGHT - 300) / 2

    ctx.font = '24px "ZCOOL KuaiLe", sans-serif'
    ctx.fillStyle = '#8B4513'
    ctx.textAlign = 'left'
    
    if (game.winner === 0) {
      // 显示当前回合
      const playerText = game.currentPlayer === 1 ? '黑子回合' : '白子回合'
      ctx.fillText(playerText, rightPanelX, uiStartY + 40)
      
      const rc = roughCanvasRef.current!
      if (game.currentPlayer === 1) {
        rc.circle(rightPanelX + 140, uiStartY + 35, 20, {
          fill: '#2D3748',
          fillStyle: 'solid',
          stroke: '#1A202C',
          strokeWidth: 2,
          roughness: 1.3
        })
      } else {
        rc.circle(rightPanelX + 140, uiStartY + 35, 20, {
          fill: '#F7FAFC',
          fillStyle: 'solid',
          stroke: '#4A5568',
          strokeWidth: 2,
          roughness: 1.3
        })
      }
    } else {
      const winnerText = game.winner === 1 ? '黑子获胜!' : '白子获胜!'
      ctx.fillText(winnerText, rightPanelX, uiStartY + 40)
    }

    const modeText = game.mode === 'pvp' ? '双人对战' : '人机对战'
    ctx.fillText(`模式: ${modeText}`, rightPanelX, uiStartY + 90)

    drawHandDrawnButton(rightPanelX, uiStartY + 140, 140, 50, '重新开始', '#4A5568')
    drawHandDrawnButton(rightPanelX, uiStartY + 210, 140, 50, '返回菜单', '#2D3748')
  }

  // 处理点击事件
  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top

    if (game.state === 'menu') {
      const centerX = canvas.width / 2
      const centerY = canvas.height / 2
      
      if (x >= centerX - 120 && x <= centerX + 120 && y >= centerY - 30 && y <= centerY + 30) {
        setGame(prev => ({
          ...prev,
          mode: 'pvp',
          state: 'playing',
          board: Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0)),
          currentPlayer: 1,
          winner: 0,
          lastMove: null,
          winningLine: null,
          playerColor: 1 // PvP模式下玩家默认黑子
        }))
      }
      
      if (x >= centerX - 120 && x <= centerX + 120 && y >= centerY + 50 && y <= centerY + 110) {
        // 人机对战 - 真正的随机分配玩家颜色
        const randomPlayerColor: 1 | 2 = Math.random() < 0.5 ? 1 : 2
        console.log('随机分配玩家颜色:', randomPlayerColor === 1 ? '黑子' : '白子') // 调试日志
        
        setGame(prev => ({
          ...prev,
          mode: 'pve',
          state: 'playing',
          board: Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0)),
          currentPlayer: 1, // 始终黑子先手
          winner: 0,
          lastMove: null,
          winningLine: null,
          playerColor: randomPlayerColor
        }))
        
        // 如果AI是黑子（玩家是白子），需要触发AI首着天元
        if (randomPlayerColor === 2) {
          aiMove()
        }
      }
      return
    }

    // 使用新的右侧面板位置
    const rightPanelX = BOARD_START_X + BOARD_WIDTH + 80
    const uiStartY = (CANVAS_HEIGHT - 300) / 2

    // 检查按钮点击（无论游戏状态如何都可以点击按钮）
    if (x >= rightPanelX && x <= rightPanelX + 140) {
      if (y >= uiStartY + 140 && y <= uiStartY + 190) {
        // 重新开始按钮
        if (game.mode === 'pve') {
          // 人机对战重新开始 - 重新随机分配玩家颜色
          const randomPlayerColor: 1 | 2 = Math.random() < 0.5 ? 1 : 2
          console.log('重新开始，随机分配玩家颜色:', randomPlayerColor === 1 ? '黑子' : '白子') // 调试日志
          
          setGame(prev => ({
            ...prev,
            board: Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0)),
            currentPlayer: 1, // 始终黑子先手
            winner: 0,
            state: 'playing',
            lastMove: null,
            winningLine: null,
            playerColor: randomPlayerColor
          }))
          
          // 如果AI是黑子，触发AI首着天元
          if (randomPlayerColor === 2) {
            aiMove()
          }
        } else {
          // PvP模式重新开始
          setGame(prev => ({
            ...prev,
            board: Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0)),
            currentPlayer: 1,
            winner: 0,
            state: 'playing',
            lastMove: null,
            winningLine: null
          }))
        }
        return
      }
      
      if (y >= uiStartY + 210 && y <= uiStartY + 260) {
        // 返回菜单按钮
        setGame(prev => ({ 
          ...prev, 
          state: 'menu'
        }))
        return
      }
    }

    // 只有在游戏进行中且不是AI思考时才允许落子
    if (game.state !== 'playing' || game.winner !== 0 || isAiThinking()) return

    // 人机对战模式下，只允许玩家在自己的回合落子
    if (game.mode === 'pve' && game.currentPlayer !== game.playerColor) return

    // 使用新的棋盘坐标计算
    const col = Math.round((x - BOARD_START_X) / CELL_SIZE)
    const row = Math.round((y - BOARD_START_Y) / CELL_SIZE)

    if (row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE) {
      if (game.board[row][col] === 0) {
        const newBoard = game.board.map(r => [...r])
        newBoard[row][col] = game.currentPlayer
        
        const winResult = checkWinner(newBoard, row, col, game.currentPlayer)
        
        if (game.mode === 'pvp') {
          setGame(prev => ({
            ...prev,
            board: newBoard,
            currentPlayer: prev.currentPlayer === 1 ? 2 : 1,
            winner: winResult.winner,
            winningLine: winResult.winningLine,
            state: winResult.winner ? 'finished' : 'playing',
            lastMove: { row, col, player: prev.currentPlayer }
          }))
        } else {
          // 人机对战模式
          const aiColor = game.playerColor === 1 ? 2 : 1
          
          setGame(prev => ({
            ...prev,
            board: newBoard,
            currentPlayer: aiColor, // 切换到AI
            winner: winResult.winner,
            winningLine: winResult.winningLine,
            state: winResult.winner ? 'finished' : 'playing',
            lastMove: { row, col, player: prev.currentPlayer }
          }))
          
          if (!winResult.winner) {
            aiMove() // 触发AI思考，500ms后一次性更新状态
          }
        }
      }
    }
  }

  return (
    <div className="w-full h-full flex items-center justify-center">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="border-2 border-amber-800 rounded-lg shadow-lg cursor-pointer"
        style={{ backgroundColor: '#FEF7ED' }}
        onClick={handleCanvasClick}
      />
    </div>
  )
}

export default GomokuGame
