// The body of every studio panel: used by the desktop dock and by the phone's full-screen views, so
// the two layouts never drift apart.
import type { BottomPanel } from '../types';
import { SmartControls } from './SmartControls';
import { Editor } from './Editor';
import { Mixer } from './Mixer';
import { Effects } from './Effects';
import { AnalysisPanel } from './AnalysisPanel';
import { ProblemsPanel } from './ProblemsPanel';
import { LyricsPanel } from './Lyrics';
import { CommentsPanel } from './Comments';
import { VersionsPanel } from './Versions';
import { ProjectsPanel } from './Projects';
import { ProposalsPanel } from './Proposals';
import { CassettesPanel } from './Cassettes';
import { DevicesPanel } from './Devices';
import { ClipsPanel } from './Clips';
import { RehearsalPanel } from './Rehearsal';
import { FlubsPanel } from './Flubs';
import { EnsemblePanel } from './Ensemble';
import { ReleasePanel } from './Release';
import { PilotPanel } from './Pilot';

export function PanelBody({ panel, localOnly = false }: { panel: BottomPanel; localOnly?: boolean }) {
  switch (panel) {
    case 'smart':
      return <SmartControls />;
    case 'editor':
      return <Editor />;
    case 'mixer':
      return <Mixer />;
    case 'fx':
      return <Effects />;
    case 'analysis':
      return <AnalysisPanel />;
    case 'problems':
      return <ProblemsPanel />;
    case 'lyrics':
      return <LyricsPanel />;
    case 'comments':
      return <CommentsPanel />;
    case 'versions':
      return <VersionsPanel />;
    case 'projects':
      return <ProjectsPanel />;
    case 'proposals':
      return <ProposalsPanel />;
    case 'cassettes':
      return <CassettesPanel />;
    case 'devices':
      return <DevicesPanel />;
    case 'clips':
      return <ClipsPanel />;
    case 'rehearsal':
      return <RehearsalPanel />;
    case 'flubs':
      return <FlubsPanel />;
    case 'ensemble':
      return localOnly ? null : <EnsemblePanel />;
    case 'release':
      return localOnly ? null : <ReleasePanel />;
    case 'pilot':
      return <PilotPanel />;
    default:
      return null;
  }
}
