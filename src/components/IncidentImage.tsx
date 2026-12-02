import {ImageOff} from 'lucide-react';
import {useState} from 'react';
import {resolveMediaUrl} from '../config/api.ts';
import {useLanguage} from '../context/LanguageContext.tsx';

export function IncidentImage({
  src,
  alt,
  className = 'w-full h-44',
}: {
  src: string | null;
  alt: string;
  className?: string;
}) {
  const {t} = useLanguage();
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveMediaUrl(src);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`${className} bg-slate-100 flex flex-col items-center justify-center gap-2 text-slate-400 border-b border-slate-200`}
      >
        <ImageOff className="w-6 h-6" />
        <span className="text-xs font-medium text-slate-500">{t.incidents.noPhoto}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-slate-100`}
    />
  );
}
