import React from 'react';

export interface VintagePanelProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}

export const VintagePanel: React.FC<VintagePanelProps> = ({ title, subtitle, children, className = '' }) => (
  <section className={['vintage-panel', className].join(' ')}>
    {(title || subtitle) && (
      <header className="vintage-panel__header">
        <div className="vintage-panel__heading">
          {title && <h3>{title}</h3>}
          {subtitle && <p>{subtitle}</p>}
        </div>
      </header>
    )}
    <div className="vintage-panel__body">{children}</div>
  </section>
);
