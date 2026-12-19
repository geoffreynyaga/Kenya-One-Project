import { Route, Routes } from "react-router-dom";

import { CreateStudy } from "./screens/CreateStudy";
import { StudyList } from "./screens/StudyList";
import { StudyWorkspace } from "./screens/StudyWorkspace";

/** Everything under /drones. Reads and writes no project state. */
export default function DroneWorkspace() {
  return (
    <div className="flex flex-1 flex-col bg-paper text-ink">
      <Routes>
        <Route index element={<StudyList />} />
        <Route path="create" element={<CreateStudy />} />
        <Route path=":studyId/*" element={<StudyWorkspace />} />
      </Routes>
    </div>
  );
}
