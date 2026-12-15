import { useEffect, useRef, useState } from 'react';
import type { Workflow } from '../engine';
import { getBrowserStorage, loadWorkflow, saveWorkflow, serializeWorkflow } from '../engine';
import { starterWorkflow } from '../samples';
import { BuilderView } from './BuilderView';
import { DraftView } from './DraftView';
import { WelcomePanel } from './WelcomePanel';
import './app.css';

type View = 'builder' | 'draft';

const REPO_URL = 'https://github.com/makenna-avakian/workflow-builder';
const CASE_STUDY_URL = `${REPO_URL}/blob/main/CASE_STUDY.md`;
const WELCOME_KEY = 'branchling:welcome-dismissed:v1';

function welcomeDismissed(): boolean {
  try {
    return getBrowserStorage()?.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
}

/** True when the builder still holds the untouched example, so replacing it loses nothing. */
function isUntouchedExample(workflow: Workflow): boolean {
  try {
    return serializeWorkflow(workflow) === serializeWorkflow(starterWorkflow);
  } catch {
    return false;
  }
}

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
  const [showWelcome, setShowWelcome] = useState(() => !welcomeDismissed());
  const [handoff, setHandoff] = useState<{ name: string; steps: number } | null>(null);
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

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      getBrowserStorage()?.setItem(WELCOME_KEY, '1');
    } catch {
      // Not being able to remember the dismissal is harmless.
    }
  };

  const startDemo = () => {
    dismissWelcome();
    setView('draft');
    requestAnimationFrame(() => document.getElementById('main')?.focus());
  };

  const sendToBuilder = (next: Workflow) => {
    if (
      !isUntouchedExample(workflow) &&
      !window.confirm(`Replace “${workflow.name}” in the builder with “${next.name}”? Export first if you want to keep it.`)
    )
      return;
    setWorkflow(next);
    setBuilderKey((k) => k + 1); // fresh editor selection for the new workflow
    setHandoff({ name: next.name, steps: next.steps.length });
    setView('builder');
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      document.getElementById('main')?.focus();
    });
  };

  const goToPreview = () => {
    const preview = document.getElementById('preview');
    preview?.scrollIntoView({ block: 'start' });
    preview?.focus();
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
          <button type="button" className="app-header__tab" aria-current={view === 'draft' ? 'page' : undefined} onClick={() => setView('draft')}>
            Draft from regulation <span className="chip chip--accent">AI</span>
          </button>
          <button type="button" className="app-header__tab" aria-current={view === 'builder' ? 'page' : undefined} onClick={() => setView('builder')}>
            Build &amp; preview
          </button>
        </nav>
        <nav aria-label="Project links" className="app-header__links">
          {!showWelcome && (
            <button type="button" className="app-header__link-button" onClick={() => setShowWelcome(true)}>
              How it works
            </button>
          )}
          <a href={CASE_STUDY_URL}>Case study</a>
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
        {showWelcome && <WelcomePanel onStartDemo={startDemo} onExploreBuilder={() => { dismissWelcome(); setView('builder'); }} onDismiss={dismissWelcome} />}
        {handoff && view === 'builder' && (
          <div className="banner banner--success app-main__notice" role="status">
            <span aria-hidden="true">🌱</span>
            <div className="stack">
              <p>
                <strong>“{handoff.name}” is in the builder</strong> with {handoff.steps} step{handoff.steps === 1 ? '' : 's'}, each still linked
                to the clause it came from (open <em>Where this came from</em> on any step). Next, fill it out the way a business owner would.
              </p>
              <div className="row">
                <button type="button" className="btn btn--small btn--primary" onClick={goToPreview}>
                  Try it as an applicant →
                </button>
                <button type="button" className="btn btn--small btn--ghost" onClick={() => setHandoff(null)}>
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}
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
