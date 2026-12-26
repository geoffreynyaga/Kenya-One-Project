/*
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of
 * this software and associated documentation files (the "Software"), to deal in
 * the Software without restriction, including without limitation the rights to
 * use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
 * of the Software, and to permit persons to whom the Software is furnished to do
 * so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 * -----
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import { lazy, Suspense, useLayoutEffect } from "react";
import { Routes, Route, useParams } from "react-router-dom";
import { useAtomValue, useSetAtom } from "jotai";
import {
  activateProjectAtom,
  activeProjectIdAtom,
  aircraftTypeAtom,
  projectsAtom,
} from "../domain/atoms";
import { isUnmannedType } from "../domain/projects";
import AviationShell from "../navigation/AviationShell";

const SrefDesign = lazy(() => import("./sref/SrefDesign"));
const PerformanceConstraints = lazy(
  () => import("./performanceConstraints/PerformanceConstraints")
);
const StallLimits = lazy(() => import("./stallLimits/StallLimits"));
const DetailedWeights = lazy(() => import("./detailedWeights/DetailedWeights"));
const VnDiagram = lazy(() => import("./vn/VnDiagram"));
const WingAndAirfoil = lazy(() => import("./wingAndAirfoil/WingAndAirfoil"));
const DragAnalysis = lazy(() => import("./drag/DragAnalysis"));
const WingStructural = lazy(() => import("./wingAndAirfoil/WingStructural"));
const AircraftLayout = lazy(() => import("./aircraftLayout/AircraftLayout"));
const MTOWSizing = lazy(() => import("./InitialSizing/MTOWSizing"));
const UasSizing = lazy(() => import("./uasSizing/UasSizing"));
const CostAnalysis = lazy(() => import("./costs/CostAnalysis"));
const TakeOff = lazy(() => import("./performance/takeOff/TakeOff"));
const Climb = lazy(() => import("./performance/climb/Climb"));
const Cruise = lazy(() => import("./performance/cruise/Cruise"));
const Range = lazy(() => import("./performance/range/Range"));
const Landing = lazy(() => import("./performance/landing/Landing"));
const TailArm = lazy(() => import("./control/tailArm/TailArm"));
const Aileron = lazy(() => import("./control/aileron/Aileron"));
const Elevator = lazy(() => import("./control/elevator/Elevator"));
const Rudder = lazy(() => import("./control/rudder/Rudder"));

/**
 * Takeoff weight depends on what is being designed. A crewed aircraft is sized by
 * the fuel-fraction methods; an unmanned one by fixed weights and mass
 * fractions, which asks different questions and closes in one expression.
 */
const SizingSheet = () => {
  const aircraftType = useAtomValue(aircraftTypeAtom);
  return isUnmannedType(aircraftType) ? <UasSizing /> : <MTOWSizing />;
};

/**
 * Opens the project the address names, and holds the sheets back until then:
 * a sheet reads its entries once, when it first appears.
 */
function useOpenProject(): { id: string | undefined; ready: boolean } {
  const { id } = useParams();
  const projects = useAtomValue(projectsAtom);
  const activeId = useAtomValue(activeProjectIdAtom);
  const activate = useSetAtom(activateProjectAtom);
  const ready = activeId === id || !projects.some((entry) => entry.id === id);

  useLayoutEffect(() => {
    if (!ready && id) activate(id);
  }, [activate, id, ready]);

  return { id, ready };
}

const ProjectDetail = () => {
  const { id, ready } = useOpenProject();
  const routes = [
    {
      path: "mtow",
      component: SizingSheet,
    },
    {
      path: "sref",
      component: SrefDesign,
    },
    {
      path: "performance-constraints",
      component: PerformanceConstraints,
    },
    {
      path: "stall-limits",
      component: StallLimits,
    },
    {
      path: "detailed-weights",
      component: DetailedWeights,
    },
    {
      path: "vn-diagram",
      component: VnDiagram,
    },
    {
      path: "wing-and-airfoil",
      component: WingAndAirfoil,
    },
    {
      path: "drag-analysis",
      component: DragAnalysis,
    },
    {
      path: "wing-structural",
      component: WingStructural,
    },
    {
      path: "aircraft-layout",
      component: AircraftLayout,
    },
    {
      path: "cost-analysis",
      component: CostAnalysis,
    },
    {
      path: "performance/take-off",
      component: TakeOff,
    },
    {
      path: "performance/climb",
      component: Climb,
    },
    {
      path: "performance/cruise",
      component: Cruise,
    },
    {
      path: "performance/range",
      component: Range,
    },
    {
      path: "performance/landing",
      component: Landing,
    },
    {
      path: "control/tail-arm",
      component: TailArm,
    },
    {
      path: "control/aileron",
      component: Aileron,
    },
    {
      path: "control/elevator",
      component: Elevator,
    },
    {
      path: "control/rudder",
      component: Rudder,
    },
  ];

  if (!ready) return null;

  return (
    <AviationShell key={id}>
      <Suspense fallback={null}>
        <Routes>
          {routes.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={<route.component />}
            />
          ))}
        </Routes>
      </Suspense>
    </AviationShell>
  );
};
ProjectDetail.displayName = "ProjectDetail";
export default ProjectDetail;
