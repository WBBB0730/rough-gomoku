
import React from 'react'
import GomokuGame from './components/GomokuGame'

function App() {
  const [isFontLoaded, setIsFontLoaded] = React.useState(false)

  React.useEffect(() => {
    Promise.all([
      document.fonts.load('42px "ZCOOL KuaiLe"', '五子棋人机双人对战黑子白子回合返回菜单重新开始获胜没睡醒的魔法师瞎画的圣光荣耀与巨龙咆哮史诗勇者打魔王前摸鱼时玩美工音效凑合着上古卷轴里失传已久禁忌朴实无华且枯燥平平奇'),
    ]).then(() => {
      setIsFontLoaded(true)
    })
  }, []);

  return (
    <div className="w-screen h-screen overflow-hidden bg-amber-50">
      {isFontLoaded && <GomokuGame/>}
    </div>
  )
}

export default App
