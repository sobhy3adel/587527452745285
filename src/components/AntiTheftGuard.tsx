import React, { useEffect, useRef } from 'react';
import { UiLang } from '../types/exam';

interface AntiTheftGuardProps {
  lang: UiLang;
  enabled: boolean;
  username?: string;
  deviceId?: string;
  onWarn?: (msg: string) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export const AntiTheftGuard: React.FC<AntiTheftGuardProps> = ({
  lang,
  enabled,
  onWarn,
}) => {
  const lastWarnAtRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const warnOnce = () => {
      const now = Date.now();
      if (now - lastWarnAtRef.current < 4000) return;
      lastWarnAtRef.current = now;
      onWarn?.(
        lang === 'ar'
          ? 'حماية المحتوى مفعّلة: استخدم أزرار التصدير الرسمية بدلاً من النسخ أو حفظ الصفحة.'
          : 'Content protection active: use the official export buttons instead of copying or saving.'
      );
    };

    const onContextMenu = (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      warnOnce();
    };

    const onCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      warnOnce();
    };

    const onDragStart = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const ctrlOrCmd = e.ctrlKey || e.metaKey;

      const blockedDevTools =
        key === 'f12' ||
        (ctrlOrCmd && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k'));

      const blockedPageSaveOrPrint =
        ctrlOrCmd && !isEditableTarget(e.target) && (key === 'u' || key === 's' || key === 'p');

      if (blockedDevTools || blockedPageSaveOrPrint) {
        e.preventDefault();
        e.stopPropagation();
        warnOnce();
      }
    };

    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('copy', onCopyOrCut, true);
    document.addEventListener('cut', onCopyOrCut, true);
    document.addEventListener('dragstart', onDragStart, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('contextmenu', onContextMenu, true);
      document.removeEventListener('copy', onCopyOrCut, true);
      document.removeEventListener('cut', onCopyOrCut, true);
      document.removeEventListener('dragstart', onDragStart, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [enabled, lang, onWarn]);

  return null;
};
