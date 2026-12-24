import { Link } from "react-router-dom";

import { useStudy } from "../state/StudyProvider";
import { Unavailable } from "./Unavailable";

export function ChooseProfile() {
  const { study } = useStudy();
  return (
    <Unavailable>
      <Link
        to={`/drones/${study.id}/mission`}
        className="font-medium text-ink underline"
      >
        Choose a flight profile
      </Link>{" "}
      first. It decides which phases this flight has.
    </Unavailable>
  );
}
