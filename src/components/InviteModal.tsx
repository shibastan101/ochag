import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  RefreshCw,
  Share2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Member, Project } from '../types';
import { Avatar, Button, Modal } from './ui';

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      resolve();
    } catch {
      reject(new Error('Не удалось скопировать'));
    } finally {
      document.body.removeChild(textarea);
    }
  });
}

export function InviteModal({
  open,
  onClose,
  project,
  members,
  currentUserId,
  onlineIds,
  onRotate,
  notify,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
  members: Member[];
  currentUserId: string;
  onlineIds: string[];
  onRotate: () => Promise<void>;
  notify: (title: string, message?: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [copied, setCopied] = useState(false);
  const [rotateConfirm, setRotateConfirm] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [inviteCode, setInviteCode] = useState(project.inviteCode);
  const inviteUrl = `${window.location.origin}/invite/${inviteCode}`;

  useEffect(() => {
    if (!open) return;
    setInviteCode(project.inviteCode);
    setCopied(false);
    setRotateConfirm(false);
    setRotating(false);
  }, [open, project.inviteCode]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyLink = async () => {
    try {
      await copyText(inviteUrl);
      setCopied(true);
    } catch {
      notify('Не удалось скопировать', 'Выделите ссылку и скопируйте вручную.', 'error');
    }
  };

  const shareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Очаг · ${project.name}`,
          text: 'Присоединяйся к нашему общему проекту в Очаге.',
          url: inviteUrl,
        });
        return;
      } catch {
        return;
      }
    }
    copyLink();
  };

  const rotate = async () => {
    setRotating(true);
    try {
      await onRotate();
      setRotateConfirm(false);
      notify('Ссылка обновлена', 'Старая ссылка больше не действует.');
      setCopied(false);
    } catch (caught) {
      notify(
        'Не удалось обновить ссылку',
        caught instanceof Error ? caught.message : undefined,
        'error',
      );
    } finally {
      setRotating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={members.length > 1 ? 'Ваш общий проект' : 'Пригласите партнёра'}
      subtitle={
        members.length > 1
          ? 'Вы уже ведёте этот проект вместе. Ссылку можно сохранить на будущее.'
          : 'Отправьте ссылку партнёру — он присоединится к проекту после входа.'
      }
      size="md"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Готово
        </Button>
      }
    >
      <div className="invite-modal">
        <div className="invite-hero">
          <div className="invite-hero-avatars">
            {members.slice(0, 2).map((member) => (
              <Avatar
                key={member.id}
                name={member.name}
                color={member.color}
                size={48}
                online={onlineIds.includes(member.id)}
              />
            ))}
            {members.length < 2 && (
              <span className="invite-empty-avatar">
                <UserPlus size={20} />
              </span>
            )}
            <span className="invite-hero-line" />
          </div>
          <div>
            <strong>
              {members.length > 1
                ? `${members.length} участника уже вместе`
                : 'Один проект — два участника'}
            </strong>
            <p>
              {members.length > 1
                ? 'Все взносы и покупки синхронизируются автоматически.'
                : 'Партнёр увидит бюджет, историю взносов и список покупок.'}
            </p>
          </div>
        </div>

        <div className="invite-link-block">
          <span className="invite-label">
            <Link2 size={15} /> Ссылка-приглашение
          </span>
          <div className="invite-link-row">
            <input readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} />
            <Button
              variant={copied ? 'soft' : 'primary'}
              icon={copied ? <Check size={17} /> : <Copy size={17} />}
              onClick={copyLink}
            >
              {copied ? 'Скопировано' : 'Копировать'}
            </Button>
          </div>
          <div className="invite-link-actions">
            <button type="button" onClick={shareLink}>
              <Share2 size={15} /> Поделиться
            </button>
            {project.role === 'owner' && (
              <>
                {!rotateConfirm ? (
                  <button type="button" onClick={() => setRotateConfirm(true)}>
                    <RefreshCw size={15} /> Обновить ссылку
                  </button>
                ) : (
                  <span className="invite-rotate-confirm">
                    Старая ссылка перестанет работать.
                    <button type="button" onClick={rotate} disabled={rotating}>
                      {rotating ? 'Обновляем…' : 'Да, обновить'}
                    </button>
                    <button type="button" onClick={() => setRotateConfirm(false)} disabled={rotating}>
                      Отмена
                    </button>
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="invite-members">
          <p className="invite-label">
            <Users size={15} /> В проекте
          </p>
          {members.map((member) => (
            <div className="invite-member-row" key={member.id}>
              <Avatar
                name={member.name}
                color={member.color}
                size={34}
                online={onlineIds.includes(member.id)}
              />
              <div>
                <span>
                  {member.name}
                  {member.id === currentUserId && <em>это вы</em>}
                </span>
                <small>{member.role === 'owner' ? 'Владелец проекта' : 'Участник'}</small>
              </div>
              {onlineIds.includes(member.id) && <span className="invite-online">в сети</span>}
            </div>
          ))}
        </div>

        <p className="invite-note">
          Ссылка действует, пока вы её не обновите. Не отправляйте её посторонним.
        </p>
      </div>
    </Modal>
  );
}
