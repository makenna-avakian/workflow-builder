import { useEffect, useRef, useState } from 'react';
import type { Workflow } from '../engine';
import { getBrowserStorage, loadWorkflow, saveWorkflow } from '../engine';
import { starterWorkflow } from '../samples';
import { BuilderView } from './BuilderView';
import { DraftView } from './DraftView';
import './app.css';

type View = 'builder' | 'draft';

const REPO_URL = 'https://github.com/makenna-avakian/workflow-builder';

function initialState(): { workflow: Workflow; notice: string | null } {
  const result = loadWorkflow(getBrowserStorage());
  if (result.status === 'loaded') return { workflow: result.workflow, notice: null };
  if (result.status === 'error') return { workflow: starterWorkflow, notice: `${result.message} We loaded the example instead.` };
  return { workflow: starterWorkflow, notice: null };
}

export function App() {
  const [{ workflow, notice }, setState] = useState(initialState);
  const [view, setView] = useState<View>('builder');
  const [saveMessage, setSaveMessage] = useState('Saved in this browser');
  const [builderKey, setBuilderKey] = useState(0);
  const firstRender = useRef(true);

  const setWorkflow = (next: Workflow) => setState((prev) => ({ ...prev, workflow: next }));

  // Debounced autosave. Storage failures are reported, never thrown.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setSaveMessage('Saving…');
    const timer = window.setTimeout(() => {
      const result = saveWorkflow(getBrowserStorage(), workflow);
      setSaveMessage(result.ok ? 'Saved in this browser' : `Not saved: ${result.message}`);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [workflow]);

  const sendToBuilder = (next: Workflow) => {
    if (!window.confirm(`Replace “${workflow.name}” in the builder with “${next.name}”? Export first if you want to keep it.`)) return;
    setWorkflow(next);
    setBuilderKey((k) => k + 1); // fresh editor selection for the new workflow
    setView('builder');
    requestAnimationFrame(() => document.getElementById('main')?.focus());
  };

  const storybookUrl = `${import.meta.env.BASE_URL}storybook/`;

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="app-header">
        <div className="app-header__brand">
          <svg className="app-header__logo" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 30V14M16 20c0-5 -6-6-9-6M16 14c0-5 5-8 9-8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <circle cx="7" cy="14" r="3.5" fill="currentColor" />
            <circle cx="25" cy="6" r="3.5" fill="currentColor" />
          </svg>
          <div>
            <p className="app-header__name">Branchling</p>
            <p className="app-header__tagline">Grow branching workflows from the rulebook up</p>
          </div>
        </div>
        <nav aria-label="Views" className="app-header__nav">
          <button type="button" className="app-header__tab" aria-current={view === 'builder' ? 'page' : undefined} onClick={() => setView('builder')}>
            Builder
          </button>
          <button type="button" className="app-header__tab" aria-current={view === 'draft' ? 'page' : undefined} onClick={() => setView('draft')}>
            Draft from regulation <span className="chip chip--accent">AI</span>
          </button>
        </nav>
        <nav aria-label="Project links" className="app-header__links">
          <a href={storybookUrl}>Storybook</a>
          <a href={REPO_URL}>GitHub</a>
        </nav>
      </header>

      <main id="main" tabIndex={-1} className="app-main">
        {notice && (
          <div className="banner banner--error app-main__notice" role="alert">
            <p>{notice}</p>
            <button type="button" className="btn btn--small" onClick={() => setState((prev) => ({ ...prev, notice: null }))}>
              Dismiss
            </button>
          </div>
        )}
        <h1 className="visually-hidden">{view === 'builder' ? 'Workflow builder' : 'Draft a workflow from a regulation'}</h1>
        <div hidden={view !== 'builder'}>
          <BuilderView key={builderKey} workflow={workflow} onChange={setWorkflow} saveMessage={saveMessage} />
        </div>
        <div hidden={view !== 'draft'}>
          <DraftView onSendToBuilder={sendToBuilder} />
        </div>
      </main>

      <footer className="app-footer">
        <p>
          Branchling is a fictional portfolio project by Makenna Avakian. Sample regulations are made up. Not legal advice!
        </p>
      </footer>
    </>
  );
}
