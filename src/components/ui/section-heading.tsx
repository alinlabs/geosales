import { cn } from '@/lib/utilitas/cn';

export function splitDualToneTitle(raw: string): [string, string] {
  const clean = raw.trim();
  if (!clean) return ['', ''];
  const colonIdx = clean.indexOf(': ');
  if (colonIdx > 0 && colonIdx < clean.length - 2) {
    return [clean.slice(0, colonIdx + 1).trim(), clean.slice(colonIdx + 2).trim()];
  }
  const commaIdx = clean.indexOf(', ');
  if (commaIdx > 0 && commaIdx < clean.length - 2) {
    return [clean.slice(0, commaIdx).trim(), clean.slice(commaIdx + 2).trim()];
  }
  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean, ''];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
}

export interface SectionHeadingProps {
  id?: string;
  eyebrow?: string;
  title: string;
  titleSecondLine?: string;
  description?: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  titleSecondLine,
  description,
  as: Heading = 'h2',
  className,
}: SectionHeadingProps) {
  const isMainTitle = Heading === 'h1';
  const [line1, line2] = isMainTitle
    ? titleSecondLine !== undefined
      ? [title, titleSecondLine]
      : splitDualToneTitle(title)
    : [title, titleSecondLine ?? ''];

  return (
    <div
      className={cn(
        isMainTitle ? 'max-w-4xl' : 'max-w-2xl',
        'space-y-1.5 sm:space-y-3',
        className,
      )}
    >
      {eyebrow && (
        <p className="text-[11px] font-semibold tracking-wider text-[var(--warna-teks-utama)] sm:text-xs">
          {eyebrow}
        </p>
      )}
      <Heading
        id={id}
        className={cn(
          isMainTitle
            ? 'font-bold text-[clamp(1.6rem,4.2vw,3.125rem)] leading-[1.14] tracking-[-0.02em] sm:text-[clamp(2.15rem,4vw,3.25rem)] sm:leading-[1.12]'
            : Heading === 'h2'
              ? 'font-semibold text-[clamp(1.2rem,2.6vw,2.125rem)] leading-[1.24] text-[var(--warna-teks-utama)] sm:text-[clamp(1.5rem,2.6vw,2.125rem)]'
              : 'font-semibold text-base leading-snug text-[var(--warna-teks-utama)] sm:text-xl',
        )}
      >
        {isMainTitle ? (
          <>
            <span className="block text-[var(--warna-aksen-emas)]">{line1}</span>
            {line2 && (
              <span className="block text-[var(--warna-teks-utama)]">{line2}</span>
            )}
          </>
        ) : (
          title
        )}
      </Heading>
      {description && (
        <p className="max-w-[64ch] text-xs leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-base">
          {description}
        </p>
      )}
    </div>
  );
}
