import React from "react";

interface GreetingHeaderProps {
  sectionTitle: string;
  sectionDescription: string;
}

export const GreetingHeader: React.FC<GreetingHeaderProps> = ({
  sectionTitle,
  sectionDescription,
}) => {
  return (
    <div className="space-y-1">
      <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
        {sectionTitle}
      </h1>
      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        {sectionDescription}
      </p>
    </div>
  );
};
