'use client';

import type { ArtifactProps } from '../types';

export interface ChatPayload {
  channel?: string;
  workspace?: string;
  messages?: Array<{
    author: string;
    initials?: string;
    time?: string;
    text: string;
    external?: boolean;
    self?: boolean;
    attachment?: { name: string; size?: string };
    link?: { text: string; href: string };
  }>;
}

/**
 * Teams / Slack. Chrome fidelity is what sells it — a practitioner recognises
 * the compose bar and the EXTERNAL pill before they read a word.
 */
export default function ChatView({ payload, chrome = 'teams' }: ArtifactProps) {
  const chat = (payload ?? {}) as ChatPayload;
  const slack = chrome === 'slack';

  return (
    <div className={`artifact chat-view chrome-${chrome}`}>
      <div className="chat-chrome">
        <span className="chat-app">{slack ? 'Slack' : 'Microsoft Teams'}</span>
        <span className="chat-channel mono">
          {slack ? '#' : ''}
          {chat.channel}
        </span>
        {chat.workspace && <span className="chat-workspace">{chat.workspace}</span>}
      </div>

      <div className="chat-thread">
        {(chat.messages ?? []).map((m, i) => (
          <div key={i} className={`chat-msg${m.self ? ' is-self' : ''}`}>
            <span className="chat-avatar" aria-hidden="true">
              {m.initials ?? m.author.slice(0, 2).toUpperCase()}
            </span>
            <div className="chat-body">
              <div className="chat-meta">
                <span className="chat-author">{m.author}</span>
                {m.external && <span className="chat-external">EXTERNAL</span>}
                {m.time && <span className="chat-time">{m.time}</span>}
              </div>
              <p className="chat-text">{m.text}</p>
              {m.link && (
                <div className="chat-link">
                  <span className="chat-link-text">{m.link.text}</span>
                  <span className="chat-link-href mono">{m.link.href}</span>
                </div>
              )}
              {m.attachment && (
                <span className="attachment">
                  <span aria-hidden="true">📎</span> {m.attachment.name}
                  {m.attachment.size && <span className="muted"> ({m.attachment.size})</span>}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="chat-compose" aria-hidden="true">
        <span className="chat-compose-placeholder">
          {slack ? 'Message' : 'Type a new message'}
        </span>
      </div>
    </div>
  );
}
