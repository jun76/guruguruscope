import { BookOpen, ChevronDown, Globe2, Volume2, VolumeX } from 'lucide-react'
import { effect } from '../core/audio'
import { japaneseTitle, latinTitle } from '../core/model'
import { type Lang, type Words, languages, localeKeys } from '../i18n'
import { AiButton } from './Settings'

export type LocaleProps = { t: Words; lang: Lang; setLang: (l: Lang) => void }
type Props = LocaleProps & {
  help: () => void
  ai: () => void
  inert: boolean
  sound: boolean
  setSound: (on: boolean) => void
}

export function LanguagePicker({ t, lang, setLang, id = 'language' }: LocaleProps & { id?: string }) {
  return (
    <label className="language">
      <Globe2 />
      <span>{languages[lang]}</span>
      <ChevronDown />
      <select
        name="language"
        id={id}
        aria-label={t.language}
        value={lang}
        onChange={e => {
          setLang(e.target.value as Lang)
          effect('pop')
        }}
      >
        {localeKeys.map(k => (
          <option lang={lang === 'ja' && k === 'zh' ? 'en' : k} key={k} value={k}>
            {lang === 'ja' && k === 'zh' ? 'Chinese' : languages[k]}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Header({ t, lang, setLang, help, ai, inert, sound, setSound }: Props) {
  const soundTitle = sound ? t.audioOff : t.audioOn
  const japanese = lang === 'ja'
  return (
    <header className="masthead" inert={inert}>
      <h1>
        <img
          alt={japanese ? japaneseTitle : latinTitle}
          lang={japanese ? 'ja' : 'en'}
          width="1000"
          height="195"
          src={japanese ? '/art/logo.webp' : '/art/logo-latin.webp'}
        />
      </h1>
      <div className="header-tools">
        <AiButton t={t} open={ai} />
        <button className="mini-link how" id="help" aria-label={t.help} title={t.help} onClick={help}>
          <BookOpen />
          <span>{t.help}</span>
        </button>
        <button
          className="sound"
          id="sound"
          aria-pressed={sound}
          aria-label={soundTitle}
          title={soundTitle}
          onClick={() => setSound(!sound)}
        >
          {sound ? <Volume2 /> : <VolumeX />}
        </button>
        <LanguagePicker t={t} lang={lang} setLang={setLang} />
      </div>
    </header>
  )
}
