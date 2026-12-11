import { Link } from '@heroui/react';
import { APP, COURSE, LINKS, authorLine } from '../../config/course.js';
import { t } from '../../i18n/en.js';

export default function AppFooter() {
  const sep = t.common.separator;
  return (
    <footer className="border-t border-separator bg-surface-secondary/40">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 text-sm text-muted sm:grid-cols-3">
        <div>
          <p className="font-medium text-foreground">{t.footer.course}</p>
          <p>
            {COURSE.course}
            {sep}
            {COURSE.phase}
          </p>
          <p>
            {COURSE.instructor}
            {sep}
            {COURSE.semester}
          </p>
        </div>
        <div>
          <p className="font-medium text-foreground">{t.footer.author}</p>
          <p className="tabular">{authorLine()}</p>
        </div>
        <div className="space-y-1">
          <p>
            <span className="font-medium text-foreground">{APP.name}</span> {t.footer.version}{' '}
            <span className="tabular">{APP.version}</span>
            {sep}
            {t.footer.commit} <code className="font-mono text-xs">{APP.commit}</code>
          </p>
          <p>
            <Link href={LINKS.repo} target="_blank" rel="noopener noreferrer">
              {t.footer.repo}
            </Link>
            {sep}
            <Link href={LINKS.courseRepo} target="_blank" rel="noopener noreferrer">
              {t.footer.courseRepo}
            </Link>
          </p>
          <p>{t.footer.privacy}</p>
        </div>
      </div>
    </footer>
  );
}
