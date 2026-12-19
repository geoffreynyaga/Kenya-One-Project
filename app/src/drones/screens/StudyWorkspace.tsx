import { useQuery } from "@tanstack/react-query";
import { Route, Routes, useParams } from "react-router-dom";

import { StudyProvider, useStudy } from "../state/StudyProvider";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore, StudyUnreadableError } from "../storage/studyStore";
import { Button, ButtonLink, Notice } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { StudyHeader } from "../ui/StudyHeader";
import { SaveProblem, SaveStatus } from "../ui/SaveStatus";
import { RenameStudy } from "./RenameStudy";

function StudyScreens() {
  const { study } = useStudy();
  return (
    <>
      <StudyHeader>
        <span className="truncate uppercase text-panel">{study.name}</span>
        <SaveStatus />
      </StudyHeader>
      <SaveProblem />
      <Routes>
        <Route path="*" element={<RenameStudy />} />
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
