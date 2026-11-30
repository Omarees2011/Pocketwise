import React from 'react';

interface LiquidGlassInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  leftIcon?: React.ReactNode;
  error?: string;
  containerClassName?: string;
}

export const LiquidGlassInput: React.FC<LiquidGlassInputProps> = ({
  label,
  leftIcon,
  error,
  containerClassName = '',
  className = '',
  id,
  ...rest
}) => {
  return (
    <div className={containerClassName}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5A645E] dark:text-[#98A29D]">
            {leftIcon}
          </span>
        )}
        <input
          id={id}
          className={`w-full min-h-[44px] ${leftIcon ? 'pl-10 pr-3.5' : 'px-3.5'} rounded-2xl liquid-glass-input text-sm text-[#111413] dark:text-[#F4F6F5] placeholder:text-[#78827C] dark:placeholder:text-[#78827C] focus:outline-none focus:ring-2 focus:ring-[#168049]/40 dark:focus:ring-[#34D399]/40 transition-shadow ${className}`}
          {...rest}
        />
      </div>
      {error && (
        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

interface LiquidGlassSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  containerClassName?: string;
}

export const LiquidGlassSelect: React.FC<LiquidGlassSelectProps> = ({
  label,
  containerClassName = '',
  className = '',
  id,
  children,
  ...rest
}) => {
  return (
    <div className={containerClassName}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-1.5"
        >
          {label}
        </label>
      )}
      <select
        id={id}
        className={`w-full min-h-[44px] px-3.5 rounded-2xl liquid-glass-input text-sm text-[#111413] dark:text-[#F4F6F5] focus:outline-none focus:ring-2 focus:ring-[#168049]/40 dark:focus:ring-[#34D399]/40 transition-shadow ${className}`}
        {...rest}
      >
        {children}
      </select>
    </div>
  );
};
