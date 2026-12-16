import React, { useRef } from 'react';
import { AlertCircle, Music, Pause, Play, Trash2, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { Language } from '../types/game';
import { t } from '../i18n/translations';
import { RoomMusicControls } from '../hooks/useRoomMusic';
import { soundFX } from '../utils/sound';

interface RoomMusicBarProps {
  lang: Language;
  isHost: boolean;
  music: RoomMusicControls;
  variant?: 'card' | 'modal';
  onClose?: () => void;
}

export const RoomMusicBar: React.FC<RoomMusicBarProps> = ({
  lang,
  isHost,
  music,
  variant = 'card',
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { musicState, downloadProgress, isTrackReady, needsUnlock, localMuted, localVolume, musicError } = music;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    soundFX.playClick();
    void music.selectHostMusic(file);
  };

  const openPicker = () => {
    soundFX.playClick();
    fileInputRef.current?.click();
  };

  const formatSizeMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const innerContent = (
    <div className="flex flex-col gap-3">
      {isHost ? (
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac"
          onChange={handleFileChange}
          className="hidden"
        />
      ) : null}

      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              musicState?.isPlaying
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.05] border-white/10 text-amber-300'
            }`}
          >
            <Music size={17} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {t(lang, 'roomMusic')}
              </span>
              {musicState ? (
                <span
                  className={`text-[11px] font-semibold ${
                    musicState.isPlaying ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  · {musicState.isPlaying ? t(lang, 'musicPlaying') : t(lang, 'musicPaused')}
                </span>
              ) : null}
            </div>
            <div className="text-sm font-semibold text-slate-100 truncate">
              {musicState ? musicState.name : t(lang, 'noMusicSelected')}
            </div>
            {musicState ? (
              <div className="text-[11px] text-slate-400">
                {formatSizeMb(musicState.size)}
                {!isHost && !isTrackReady
                  ? ` · ${t(lang, 'loadingMusic', { pct: downloadProgress })}`
                  : ''}
              </div>
            ) : !isHost ? (
              <div className="text-[11px] text-slate-500">
                {t(lang, 'hostOnlyMusicHint')}
              </div>
            ) : null}
          </div>
        </div>

        {variant === 'modal' && onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-slate-300 shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        ) : null}
      </div>

      {/* Client Download Progress Bar */}
      {musicState && !isHost && !isTrackReady ? (
        <div className="w-full h-1.5 rounded-full bg-black/50 overflow-hidden">
          <div
            className="h-full bg-amber-400 transition-all duration-200"
            style={{ width: `${Math.max(4, downloadProgress)}%` }}
          />
        </div>
      ) : null}

      {/* Validation Error */}
      {musicError ? (
        <div className="flex items-center gap-1.5 text-xs text-rose-400">
          <AlertCircle size={14} className="shrink-0" />
          <span>
            {musicError === 'TOO_LARGE' ? t(lang, 'musicTooLarge') : t(lang, 'musicInvalidFile')}
          </span>
        </div>
      ) : null}

      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile Autoplay Unlock Button */}
          {needsUnlock && isTrackReady ? (
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                music.unlockAudio();
              }}
              className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Play size={14} fill="currentColor" />
              {t(lang, 'tapToListen')}
            </button>
          ) : null}

          {/* Host Controls */}
          {isHost ? (
            musicState ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    music.toggleHostMusicPlay();
                  }}
                  className="h-10 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {musicState.isPlaying ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
                  <span>{musicState.isPlaying ? t(lang, 'musicPaused') : t(lang, 'musicPlaying')}</span>
                </button>

                <button
                  type="button"
                  onClick={openPicker}
                  className="h-10 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Upload size={14} />
                  <span>{t(lang, 'changeMusic')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    music.clearHostMusic();
                  }}
                  aria-label={t(lang, 'clearMusic')}
                  title={t(lang, 'clearMusic')}
                  className="w-10 h-10 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 border border-white/10 text-slate-300 hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 size={15} />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={openPicker}
                className="h-10 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Upload size={15} />
                <span>{t(lang, 'pickMusic')}</span>
              </button>
            )
          ) : null}
        </div>

        {/* Listener Local Volume & Mute */}
        {musicState ? (
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                music.toggleLocalMute();
              }}
              aria-label={localMuted ? t(lang, 'unmuteMusic') : t(lang, 'muteMusic')}
              className="w-9 h-9 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
            >
              {localMuted || localVolume === 0 ? (
                <VolumeX size={15} className="text-slate-500" />
              ) : (
                <Volume2 size={15} className="text-emerald-400" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={localMuted ? 0 : localVolume}
              onChange={(e) => music.setLocalVolume(Number(e.target.value))}
              aria-label={t(lang, 'volume')}
              className="w-20 sm:w-24 accent-amber-400 cursor-pointer"
            />
          </div>
        ) : null}
      </div>
    </div>
  );

  if (variant === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md bg-[#111720] border border-white/15 rounded-2xl p-4 sm:p-5 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {innerContent}
        </div>
      </div>
    );
  }

  return (
    <section className="bg-[#111720] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4">
      {innerContent}
    </section>
  );
};
