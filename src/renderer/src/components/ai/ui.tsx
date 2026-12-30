import type { ButtonHTMLAttributes, ReactNode } from 'react';

export const fieldClass =
  'min-h-11 w-full rounded-xl border border-soft bg-deep px-3 text-ink disabled:opacity-60';

export function Button({
  main = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { main?: boolean }) {
  const look = main
    ? 'bg-rose text-deep hover:bg-rose-bright'
    : 'border border-soft text-ink hover:bg-deep';
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 shrink-0 rounded-full px-5 font-semibold whitespace-nowrap disabled:opacity-60 ${look}`}
    />
  );
}

export const LinkButton = (props: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...props} className="min-h-6 text-rose underline underline-offset-4" />
);

export const Problem = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-xl border border-rose p-3">
    {children}
  </p>
);
