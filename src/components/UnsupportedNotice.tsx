import React from 'react';
import { AlertCircle } from 'lucide-react';
import { UNSUPPORTED_FEATURE_MESSAGE } from '../types/router';

interface UnsupportedNoticeProps {
  featureName: string;
  detail?: string;
}

export const UnsupportedNotice: React.FC<UnsupportedNoticeProps> = ({ featureName, detail }) => {
  return (
    <div className="rounded-xl border border-[#1B2F52] bg-[#081223] p-5 flex items-start gap-3.5">
      <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-100">{featureName}</p>
        <p className="text-sm text-amber-300/95">{UNSUPPORTED_FEATURE_MESSAGE}</p>
        {detail && <p className="text-xs text-slate-400 leading-relaxed">{detail}</p>}
      </div>
    </div>
  );
};
