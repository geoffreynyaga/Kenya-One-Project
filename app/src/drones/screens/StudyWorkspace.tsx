import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, Route, Routes, useParams } from "react-router-dom";

import { StudyProvider, useStudy } from "../state/StudyProvider";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore, StudyUnreadableError } from "../storage/studyStore";
import { Button, ButtonLink, Notice } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { StudyHeader } from "../ui/StudyHeader";
import { SaveProblem, SaveStatus, UndoButton } from "../ui/SaveStatus";
import { StepNav } from "../ui/StepNav";
import { LaunchStep } from "./LaunchStep";
import { LayoutStep } from "./LayoutStep";
import { MissionStep } from "./MissionStep";
import { RangeStep } from "./RangeStep";
import { AltitudeStep } from "./AltitudeStep";
import { TimeStep } from "./TimeStep";
import { PayloadStep } from "./PayloadStep";
import { ReviewStep } from "./ReviewStep";
import { DesignStep } from "./DesignStep";
import { RevisionsStep } from "./RevisionsStep";
import { SizingStep } from "./SizingStep";
import { EnergyStep } from "./EnergyStep";
import { EvidenceStep } from "./EvidenceStep";
import { ObjectivesStep } from "./ObjectivesStep";
import { SearchStep } from "./SearchStep";
import { ProposalsStep } from "./ProposalsStep";
import { RenameStudy } from "./RenameStudy";

function StudyScreens() {
  const { study } = useStudy();
  return (
    <>
      <StudyHeader>
        <Link
          to={`/drones/${study.id}/name`}
          title="Rename this study"
          className="truncate uppercase text-panel no-underline hover:text-white hover:underline"
        >
          {study.name}
        </Link>
        <UndoButton />
        <SaveStatus />
      </StudyHeader>
      <StepNav />
      <SaveProblem />
      <Routes>
        <Route path="launch" element={<LaunchStep />} />
        <Route path="layout" element={<LayoutStep />} />
        <Route path="mission" element={<MissionStep />} />
        <Route path="range" element={<RangeStep />} />
        <Route path="altitude" element={<AltitudeStep />} />
        <Route path="time" element={<TimeStep />} />
        <Route path="payload" element={<PayloadStep />} />
        <Route path="review" element={<ReviewStep />} />
        <Route path="design" element={<DesignStep />} />
        <Route path="revisions" element={<RevisionsStep />} />
        <Route path="sizing" element={<SizingStep />} />
        <Route path="energy" element={<EnergyStep />} />
        <Route path="evidence" element={<EvidenceStep />} />
        <Route path="objectives" element={<ObjectivesStep />} />
        <Route path="search" element={<SearchStep />} />
        <Route path="proposals" element={<ProposalsStep />} />
        <Route path="name" element={<RenameStudy />} />
        <Route path="*" element={<Navigate to="../mission" replace />} />
      </Routes>
    </>
  );
}

export function StudyWorkspace() {
  const { studyId = "" } = useParams();
  const query = useQuery({
    queryKey: studyKeys.detail(studyId),
    queryFn: () => getStudyStore().get(studyId),
    retry: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  if (query.data) {
    return (
      <StudyProvider key={query.data.id} record={query.data}>
        <StudyScreens />
      </StudyProvider>
    );
  }

  const unreadable =
    query.error instanceof StudyUnreadableError ? query.error : null;
  let message = "This study could not be read from this browser.";
  if (unreadable) message = unreadable.message;
  else if (query.isSuccess)
    message = "There is no study with this link in this browser.";

  return (
    <>
      <StudyHeader />
      <main className="flex-1 p-6">
        {query.isPending ? (
          <p className="font-mono text-meta tracking-tab text-ink-faint">OPENING STUDY</p>
        ) : (
          <Notice
            actions={
              <>
                {unreadable ? (
                  <Button
                    onClick={() =>
                      downloadJson("unreadable-study.json", unreadable.raw)
                    }
                  >
                    Download
                  </Button>
                ) : null}
                <ButtonLink to="/drones">All studies</ButtonLink>
              </>
            }
          >
            {message}
          </Notice>
        )}
      </main>
    </>
  );
}
