import React from 'react';
import { X } from 'lucide-react';
import { Language } from '../types/game';
import { t } from '../i18n/translations';

interface RulesModalProps {
  lang: Language;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ lang, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#111720] border border-white/10 rounded-2xl p-5 shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold text-slate-100">{t(lang, 'rules')}</h2>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          <div className="bg-emerald-950/30 border border-emerald-500/20 rounded-xl p-4">
            <h3 className="font-display text-base font-bold text-emerald-300 mb-1.5">
              {t(lang, 'unoName')}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">{t(lang, 'rulesUnoBody')}</p>
          </div>

          <div className="bg-rose-950/30 border border-rose-500/20 rounded-xl p-4">
            <h3 className="font-display text-base font-bold text-rose-300 mb-1.5">
              {t(lang, 'mafiaName')}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">{t(lang, 'rulesMafiaBody')}</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
        >
          {t(lang, 'close')}
        </button>
      </div>
    </div>
  );
};
