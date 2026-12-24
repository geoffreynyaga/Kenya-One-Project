import tokens from "../../design-tokens";

const { colors } = tokens;

/** The example twin from above, drawn to scale from its sheet results. */
export function TwinPlan() {
  return (
    <svg
      viewBox="0 0 1440 1010"
      role="img"
      aria-label="Plan view of a light twin to scale: 13.67 metres span, 10.02 metres long, tail 6.01 metres behind the wing"
      className="block w-full min-w-[760px] fill-ink text-[16px]"
    >

<g fill={colors.studio.panel} stroke={colors.ink.DEFAULT} strokeWidth="2" strokeLinejoin="round">
<path d="M118.6 326.1 720.0 300.6 1321.4 326.1 1321.4 417.5 720.0 503.5 118.6 417.5Z" /><path d="M359.2 424.7 178.8 405.6 178.8 426.1 359.2 451.9Z" fill={colors.studio.trough} /><path d="M1080.8 424.7 1261.2 405.6 1261.2 426.1 1080.8 451.9Z" fill={colors.studio.trough} /><path d="M511.9 854.2 928.1 854.2 928.1 958.2 511.9 958.2Z" /><path d="M506.8 270.6c0 -50 8 -62 24 -62s24 12 24 62v110l-12 40h-24l-12 -40z" /><path d="M455.8 206.6h150" strokeWidth="3" /><path d="M885.2 270.6c0 -50 8 -62 24 -62s24 12 24 62v110l-12 40h-24l-12 -40z" /><path d="M834.2 206.6h150" strokeWidth="3" /><path d="M720.0 70.0C693.6 70.0 669.7 149.2 669.7 237.2V510.0L706.8 951.5H733.2L770.3 510.0V237.2C770.3 149.2 746.4 70.0 720.0 70.0Z" /></g>
<path d="M720.0 34.8V985.2" stroke={colors.ink.faint} strokeDasharray="14 5 3 5" />
<path d="M118.6 316.1V30.0M1321.4 316.1V30.0" stroke={colors.series.compare} /><path d="M118.6 36.0H1321.4M123.1 31.5l-9 9M1325.9 31.5l-9 9" stroke={colors.ink.DEFAULT} strokeWidth="1.5" fill="none" /><g><rect x="367.2" y="23.0" width="105" height="26" fill={colors.studio.canvas} /><text x="420.0" y="42.0" textAnchor="middle" fontWeight="500">Span 13.67 m</text></g>
<path d="M776.3 351.3H1006.1M934.1 880.2H1006.1" stroke={colors.series.compare} /><path d="M998.1 351.3V880.2M1002.6 346.8l-9 9M1002.6 875.7l-9 9" stroke={colors.ink.DEFAULT} strokeWidth="1.5" fill="none" /><rect x="932.1" y="602.7" width="132" height="26" fill={colors.studio.canvas} /><text x="998.1" y="621.7" textAnchor="middle" fontWeight="500">Tail arm 6.01 m</text>
<path d="M269.4 443.1v34" stroke={colors.ink.faint} /><text x="269.4" y="497.1" textAnchor="middle">Aileron, 4.10 to 6.15 m from centre</text>
<path d="M1312.6 423.5v34" stroke={colors.ink.faint} /><text x="1271.4" y="477.5" textAnchor="middle">Tip chord 1.04 m</text>

    </svg>
  );
}
