import {useState} from 'react';
import adminCommandLogoUrl from '../assets/images/admin_command_logo_1798372862006.jpg';

interface AdminBrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<AdminBrandLogoProps['size']>, string> = {
  xs: 'h-4 w-4 rounded-[4px]',
  sm: 'h-5 w-5 rounded-md',
  md: 'h-9 w-9 rounded-lg',
  lg: 'h-12 w-12 rounded-xl',
};

export function AdminBrandLogo({
  size = 'md',
  className = '',
  alt = 'Slot Master Pro Admin Command Emblem',
}: AdminBrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const dimClass = SIZE_CLASSES[size];

  if (imgFailed) {
    return (
      <span
        className={`inline-flex items-center justify-center overflow-hidden bg-[#0B1524] ring-1 ring-amber-400/50 shrink-0 ${dimClass} ${className}`}
        aria-label={alt}
      >
        <svg
          viewBox="0 0 64 64"
          className="h-[85%] w-[85%]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M32 5L55 18V46L32 59L9 46V18L32 5Z"
            stroke="#EAB308"
            strokeWidth="3.5"
            fill="#0F2236"
          />
          <path
            d="M32 12L49 21.5V42.5L32 52L15 42.5V21.5L32 12Z"
            stroke="#10B981"
            strokeWidth="2.5"
          />
          <path
            d="M22 33L29 40L43 24"
            stroke="#34D399"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M32 15.5L33.8 19.2L37.8 19.7L34.9 22.5L35.6 26.5L32 24.6L28.4 26.5L29.1 22.5L26.2 19.7L30.2 19.2L32 15.5Z"
            fill="#FBBF24"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden bg-[#0B1524] ring-1 ring-amber-400/55 shadow-sm shrink-0 ${dimClass} ${className}`}
    >
      <img
        src={adminCommandLogoUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
