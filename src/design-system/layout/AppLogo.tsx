import { useState } from 'react';
import { IconCalendarEvent } from '@tabler/icons-react';
import { useBranding } from '@shared/hooks/useBranding';
import { cn } from '../lib/cn';

interface AppLogoProps {
  className?: string;
  iconClassName?: string;
}

export function AppLogo({ className, iconClassName }: AppLogoProps) {
  const { logoUrl } = useBranding();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(logoUrl) && failedUrl !== logoUrl;

  return (
    <div
      className={cn(
        'flex items-center justify-center overflow-hidden rounded-ds-lg bg-ds-surface-active text-ds-text',
        className,
      )}
    >
      {showImage && logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          className="h-full w-full object-contain"
          onError={() => setFailedUrl(logoUrl)}
        />
      ) : (
        <IconCalendarEvent size={22} stroke={1.8} className={iconClassName} aria-hidden="true" />
      )}
    </div>
  );
}
