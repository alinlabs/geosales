import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utilitas/cn';

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  narrow?: boolean;
}

export function Container({
  narrow = false,
  className,
  children,
  ...props
}: ContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full px-3.5 sm:px-6 lg:px-8',
        narrow ? 'max-w-[820px]' : 'max-w-[1160px]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
