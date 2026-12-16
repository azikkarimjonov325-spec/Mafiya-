import React, { useState } from 'react';
import { Gamepad2, Trophy, X } from 'lucide-react';
import { Language, PlayerProfile } from '../types/game';
import { t } from '../i18n/translations';
import { AVATAR_OPTIONS, PlayerAvatar } from './Avatars';

interface ProfileModalProps {
  profile: PlayerProfile;
  onSave: (updated: Partial<PlayerProfile>) => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ profile, onSave, onClose }) => {
  const [nickname, setNickname] = useState(profile.nickname);
  const [avatarId, setAvatarId] = useState(profile.avatarId);
  const [lang, setLang] = useState<Language>(profile.lang);
  const [muted, setMuted] = useState(profile.muted);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      nickname: nickname.trim().slice(0, 16) || 'Player',
      avatarId,
      lang,
      muted,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111720] border border-white/10 rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold text-slate-100">{t(profile.lang, 'profile')}</h2>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Stats summary */}
        <div className="grid grid-cols-3 gap-2.5 mb-5">
          <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 font-mono-num text-base font-bold text-amber-300">
              <Gamepad2 size={15} />
              {profile.gamesPlayed}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">{t(profile.lang, 'gamesPlayed')}</div>
          </div>
          <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 font-mono-num text-base font-bold text-emerald-300">
              <Trophy size={15} />
              {profile.unoWins}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">{t(profile.lang, 'unoWins')}</div>
          </div>
          <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 font-mono-num text-base font-bold text-rose-300">
              <Trophy size={15} />
              {profile.mafiaWins}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">{t(profile.lang, 'mafiaWins')}</div>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {t(profile.lang, 'nickname')}
            </label>
            <input
              type="text"
              value={nickname}
              maxLength={16}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              {t(profile.lang, 'avatar')}
            </label>
            <div className="grid grid-cols-6 gap-2">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setAvatarId(opt.id)}
                  className={`p-1 rounded-xl flex items-center justify-center transition-transform cursor-pointer ${
                    avatarId === opt.id
                      ? 'ring-2 ring-amber-400 scale-105 bg-white/10'
                      : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <PlayerAvatar avatarId={opt.id} size="sm" />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t(profile.lang, 'language')}
              </label>
              <div className="flex bg-black/40 border border-white/10 rounded-xl p-1">
                {(['uz', 'ru', 'en'] as Language[]).map((l) => (
                  <button
                    type="button"
                    key={l}
                    onClick={() => setLang(l)}
                    className={`flex-1 py-1.5 text-xs font-semibold uppercase rounded-lg cursor-pointer ${
                      lang === l ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t(profile.lang, 'sound')}
              </label>
              <button
                type="button"
                onClick={() => setMuted(!muted)}
                className={`w-full h-9 rounded-xl border text-xs font-semibold cursor-pointer ${
                  !muted
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-white/[0.04] border-white/10 text-slate-400'
                }`}
              >
                {!muted ? t(profile.lang, 'soundOn') : t(profile.lang, 'soundOff')}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            {t(profile.lang, 'save')}
          </button>
        </form>
      </div>
    </div>
  );
};
