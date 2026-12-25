# Ostrich design

Ostrich is one product with two workspaces: general aviation and drones. They share one look. This file is the reference for anyone, person or agent, changing the interface. Token names refer to `app/src/design-tokens.ts`.

## Principles

1. **The aircraft is the page.** Drawings and charts sit straight on the canvas, with no frame. Controls float over it in panels.
2. **Lead with the answer.** A screen's title says what the result means ("Climb sets the power this wing needs"), not what the sheet is called.
3. **Never hide a doubt.** Estimates look like estimates until a person confirms them. Failed checks are stated plainly.
4. **Aviation and drones are equals.** Anything shown for one on a shared page is shown for the other.

## Colour

| Role | Value | Token | Use |
| --- | --- | --- | --- |
| Canvas | `#F1F0EC` | `studio.canvas` | Every page background and every render background |
| Panel | `#FDFCFA` | `studio.panel` | Floating panels, tables, cards |
| Fill | `#ECEAE5` | `studio.fill` | Quiet buttons, selects, tracks, dividers inside panels |
| Trough | `#E6E4DF` | new: `studio.trough` | Behind segmented controls and example pickers on the canvas |
| Rule | `#DCDAD4` | new: `studio.rule` | Chart gridlines and page dividers |
| Ink | `#14171A` | `ink` | Text, primary buttons, the current page in navigation, your design's line and point |
| Body | `#3F454B` | `ink.body` | Paragraphs, unselected navigation |
| Muted | `#5A6068` | `ink.muted` | Units, notes, axis labels, comparison lines |
| Yellow | `#F5C400` | new: `attention` | Waiting on you |
| Yellow wash | `#FFF1B8` | new: `attention.wash` | Behind an estimate or a pending decision |
| Yellow line | `#8A6D00` | new: `attention.line` | Dashed underline on an estimated value |
| Red | `#E8452B` | `accent` | Limit lines and failed bars |
| Red text | `#B7361F` | `accent.dark` | Words and figures about a limit or failure |
| Red wash | `#FDECE7` | `accent.wash` | The region past a limit, and error messages |

### Yellow and red each mean one thing

- **Yellow means it is your move.** Use it for estimates to confirm, a result ready to carry to later sheets, the button that creates or names a study, and the first action on the landing page. Text on yellow is ink, never white. Allow one yellow button per screen.
- **Red means a limit or a failure.** Use it for stall limits, a part outside the wing, or a failed endurance check. Never use it for a button, an estimate, a selected item, the design point, a date or decoration.
- Colour never carries the meaning alone. Pair it with a word, a count or a shape.

### Equipment colours

These belong to parts in the 3D view and its parts list. Do not use them for status. Source: `equipmentLegend.ts`.

Battery `#DC8A1F`, payload `#3F9C7C`, flight controller `#3F73C4`, receiver `#C567A0`, motor `#C8503C`, ESC `#8A6CC2`, lift motor `#2A9DB0`, servo `#5D666E`, mass point `#8FA3AD`.

## Type

Figtree everywhere, in weights 400, 500 and 600. Turn on `tabular-nums` globally. Use the system monospace only for code and file contents. IBM Plex Sans and IBM Plex Mono retire as each aviation sheet moves over.

| Use | Size | Weight | Tracking |
| --- | --- | --- | --- |
| Landing title | 44 to 88px, line height 0.98 | 600 | -0.04em |
| Section title | 34 to 50px, line height 1.04 | 600 | -0.03em |
| Workspace title | 26px | 600 | -0.015em |
| Leading figure | 20px | 600 | -0.01em |
| Panel heading | 16 to 18px | 600 | 0 |
| Page text | 16 to 19px | 400 | 0 |
| Workspace text | 14px | 400 | 0 |
| Note | 13px | 400 | 0 |

- Write in sentence case. No all-capitals labels and no spaced-out letters.
- No small label above a title, and no sheet numbers in titles.
- Nothing below 13px.

## Shape and space

- Radius: 8px for panels and page buttons, 6px for controls inside a panel, 50% for help buttons and handles.
- No borders or heavy shadows on panels. The step from canvas to panel is enough. Over an illustrated scene, keep `shadow-panel`.
- Workspace gutter 12px, gap between panels 8px, panel padding 20px.
- Landing page: 1440px maximum width, 32px side padding, 72 to 104px between sections.

## Workspace layout

Both workspaces use the same shell.

| Area | Width | Holds |
| --- | --- | --- |
| Left | 212px | Logo, project name, navigation, revisions, save state |
| Centre | Fills | The drawing or chart, then the toolbar |
| Right | 312px | What needs attention, results, then entries |

- Start content at the top of the centre area. Do not centre it vertically.
- Order the right panel by urgency: attention, results, entries.
- The toolbar holds the previous step, view controls and the next step.
- Below about 1,100px, stack the columns. On a phone, collapse the navigation into a menu.

### Navigation

| Workspace | Groups |
| --- | --- |
| Aviation | Sizing, Performance, Control |
| Drones | Mission, Airframe, Analysis, Options |

- The selected item is ink with white text.
- A number beside an item counts what needs attention: yellow for estimates, red for problems. Do not show how many pages a group has, because it reads as a count of problems.
- A closed group shows a dot if anything inside needs attention.

## Components

**Buttons.** Yellow for the one pending action. Ink for a primary action. Fill for everything else. Say what happens: "Use 5,543 lb", not "Carry forward". Minimum height is 44px on pages and 32px in the workspace.

**One choice from several.** Trough background, with the selected item raised in white with medium-weight ink text. Never put ink or yellow behind it, because those mark buttons. The classes are in `components/choiceOption.ts`.

**Switches that combine.** Dimensions and Propellers can both be on, so they sit on a panel with fill behind each one that is on. A trough always means exactly one is chosen.

**Choice cards.** An outline drawing of the aircraft from above, nose up, then a name and one plain line. The selected card has a 2px ink outline.

**Entries.** Label, unit in muted text, help button, then the value aligned right on a dashed underline. An empty entry says "Not set".

**Estimates.** Yellow wash behind the value, then "Estimate." with its source and a Confirm button. Do not write PROVISIONAL.

**Results that cannot be calculated yet.** Do not show a column of dashes. Name the results and say what they are waiting for: "Wing area and aspect ratio appear once you confirm these."

**Problems.** One sentence each on red wash: what is wrong, then what to do. Group a long list by the sheet where it is fixed, with a link to that sheet.

**Tables.** Panel background, 1px fill dividers and muted column headings. No dark header row. Align figures right.

## Charts

- Your design's line is ink and 2.5 to 3px wide. Comparison lines are muted, 2px, and told apart by dash.
- Drone constraint curves may use hue as well as dash: climb `#3662E3`, turn `#A85F17`, ceiling `#2F7A56`, cruise ink.
- Label lines at their ends. Avoid a separate legend.
- The design point is an ink dot, 8px radius, with a 3px ring in the background colour. A white dot with an ink ring means it can be dragged.
- Draw a limit as a dashed red line with red wash past it, and name it on the chart.
- Use round tick values. Fit the scale to the curves. If a limit is far off the scale, state it beside the chart. The drone constraint chart ran to 375 W/kg while every curve sat below 70.
- Give units once, in the axis title.

## Aircraft images

- Render on `#F1F0EC` with the floor grid, so the image joins the page without an edge.
- Landing page hero: the 3D scene at full width, with the aircraft to the right and the title on empty floor to the left.
- For general aviation, use the 3D layout to show placement and the scale plan drawing to show dimensions from the sheets.
- Outline drawings: 1.6px ink line, panel fill, no colour.
- Keep dimension lines. They show that the drawing is measured.

## Words

- Plain words first: "Takeoff weight", not "Wto". Put the symbol in the help text.
- One name for each thing across both workspaces. Choose "takeoff" or "take-off", and "airfoil" or "aerofoil". The app currently mixes them.
- Titles are full statements when there is a result to report.
- Separate facts with commas or a new line, not dots.

## Accessibility

- Text contrast is at least 4.5:1. Do not use `ink.faint` for text.
- Every control works by keyboard, with a 2px ink focus outline.
- Give each chart a text description that states its result.
- Respect the reduced motion setting.

## Order of work

1. Add the new tokens and make Figtree the default typeface.
2. Move the landing page and Projects.
3. Change drone estimates from red to yellow.
4. Build the shared shell, then move the aviation sheets: Takeoff weight first, then the rest of Sizing, Performance and Control.
5. Remove the Plex fonts, the drafting grid background and the `mono` label styles.
