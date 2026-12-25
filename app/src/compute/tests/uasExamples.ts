import type { UasMission, UasSizingRequest } from "../../api/uasSizing";

export const LOITER: UasMission = {
  objective: "endurance",
  endurance_h: 24,
  airspeed_kt: 90,
  lift_to_drag: 15,
};

export const TWO_STROKE: UasSizingRequest = {
  fixed_weights: { payload_lb: 100, avionics_lb: 0, other_lb: 0 },
  fractions: { structure: 0.25, subsystems: 0.05 },
  propulsion: {
    type: "reciprocating",
    aircraft_power_to_weight: 0.05,
    powerplant_power_to_weight: 1.0,
  },
  energy: {
    mission: LOITER,
    fuel: { bsfc_lb_per_hp_h: 1.0, propeller_efficiency: 0.6 },
  },
};

export const FOUR_STROKE: UasSizingRequest = {
  ...TWO_STROKE,
  propulsion: {
    ...TWO_STROKE.propulsion,
    powerplant_power_to_weight: 0.5,
  },
  energy: {
    mission: LOITER,
    fuel: { bsfc_lb_per_hp_h: 0.5, propeller_efficiency: 0.6 },
  },
};
