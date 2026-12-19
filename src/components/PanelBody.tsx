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
import { DevicesPanel } from './Devices';
import { FlubsPanel } from './Flubs';
import { EnsemblePanel } from './Ensemble';
import { ReleasePanel } from './Release';
import { PilotPanel } from './Pilot';
import { VocalTune } from './VocalTune';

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
    case 'tune':
      return <VocalTune />;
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
    case 'devices':
      return <DevicesPanel />;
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
