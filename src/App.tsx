import { useEffect, useState } from 'react'
import { Header } from './components/Header'
import { Stage } from './components/Stage'
import { Settings } from './components/Settings'
import { Film } from './components/Film'
import { Guide, Help, PrintDialog, SoundDialog } from './components/Dialogs'
import { useStudio } from './core/studio'
import { defaultSheet, sheetSize } from './core/sheet'
import { japaneseTitle, latinTitle } from './core/model'
import { effect, soundOn } from './core/audio'
import { initialLanguage, translations } from './i18n'

type Dialog = 'print' | 'help' | 'ai'
function App() {
  const [lang, changeLanguage] = useState(initialLanguage)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [sound, setSound] = useState<boolean | null>(null)
  const [sheet, setSheet] = useState(defaultSheet)
  const s = useStudio()
  const diameter = sheetSize(s.count, sheet)?.diameter
  const t = translations[lang]
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang
    document.title = lang === 'ja' ? `${japaneseTitle} | ${latinTitle}` : latinTitle
    try {
      localStorage.setItem('language', lang)
    } catch {
      /* private browsing */
    }
  }, [lang])
  function chooseSound(on: boolean) {
    soundOn(on)
    setSound(on)
    if (on) effect('ding')
    const view = new URLSearchParams(window.location.search).get('view')
    if (sound === null && s.mode === 'disc' && s.ready && view === 'mirror') s.player.setTurned(true)
    if (sound === null && s.ready && (view === 'peek' || view === 'slow')) {
      s.player.peek()
      if (view === 'slow') s.player.setOptics('slow')
    }
  }
  function open(name: Dialog) {
    s.stopPreview()
    s.player.goTo(s.player.current)
    setDialog(name)
    effect('pop')
  }
  function close() {
    setDialog(null)
  }
  return (
    <>
      <div
        className="workshop"
        data-mode={s.mode}
        data-count={s.count}
        data-source={s.source}
        data-diameter-mm={diameter}
        data-ready={s.ready}
        data-busy={s.busy}
        data-loaded={s.frames.length}
        data-language={lang}
      >
        <Header
          lang={lang}
          t={t}
          setLang={changeLanguage}
          help={() => open('help')}
          ai={() => open('ai')}
          inert={s.player.wide}
          sound={sound === true}
          setSound={chooseSound}
        />
        <main>
          <div className="workspace">
            <Stage studio={s} t={t} />
            <Settings studio={s} t={t} diameter={diameter} onPrint={() => open('print')} />
          </div>
          <Film studio={s} t={t} />
        </main>
        {sound === null && (
          <SoundDialog t={t} lang={lang} setLang={changeLanguage} choose={chooseSound} />
        )}
        {dialog === 'print' && (
          <PrintDialog t={t} studio={s} close={close} sheet={sheet} setSheet={setSheet} />
        )}
        {dialog === 'help' && <Help t={t} studio={s} close={close} />}
        {dialog === 'ai' && <Guide t={t} studio={s} lang={lang} close={close} />}
      </div>
      <footer className="credit" inert={s.player.wide}>
        ©2026 jun
      </footer>
    </>
  )
}
export default App
