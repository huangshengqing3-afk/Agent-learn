# Console Design Guidelines

## Scope

This document owns Console presentation. The [shared design system](design-system.md) owns common primitives and accessibility; [Console](console.md) owns behavior and authority. The [composition catalog](../../frontend/apps/a13n-console/src/shared/README.md) documents implementation APIs. Harness has its own design contract.

Console is a quiet management and execution interface: names, status and the next action lead; identifiers and diagnostics remain secondary. Resource screens share list, detail, editor and settings anatomies.

## Surfaces and Type

Use cool neutrals: grouping fill about 3–4%, hairlines about 6–8%. Radii: groups/dialogs/empty states 12px, popovers/menus 10px, rows/controls/tiles 8px, chips 6px, pills fully rounded. Configuration groups use canvas and one subtle outline; nested content adds no frame. Dark mode preserves these roles.

Console uses Inter when available locally, followed by the platform sans-serif stack. The creative sidebar bundles Inter for Latin text and falls back to the system font for Chinese. Contextual settings navigation uses the platform stack. Interface text uses 13px and prose uses 14px at 1.6 line height. Regular weight is 400; interface emphasis is 500, with slightly tightened title tracking. Use only the needed roles, without fractional local sizes.

| Element                    | Size / weight | Color     |
| -------------------------- | ------------- | --------- |
| Page title                 | 24px / 500    | text      |
| Dialog title               | 17px / 500    | text      |
| Section title              | 15px / 500    | text      |
| Row name                   | 14px / 500    | text      |
| Field label                | 13px / 500    | text      |
| Body, table cells          | 13px / 400    | text      |
| Page and section summaries | 13px / 400    | secondary |
| Help text, metadata        | 12px / 400    | secondary |
| Table headers              | 12px / 500    | secondary |
| Rail and group headings    | 11px / 500    | secondary |
| Identifiers, keys, URLs    | 12px / 400    | secondary |

`StatePill` maps domain states to semantic variants: a 6px dot and 12px medium label, settled states untinted and attention states at 10–12% tint. Tables and identity headers retain pills. Markdown links use signal color, medium weight and persistent underline; hover strengthens it. Same-origin Agent and Run detail links in Markdown use compact neutral resource references: a 14px type icon, 13px medium name, 12px trailing chevron, surface fill, inset hairline and 6px corners. They are at least 26px high, wrap long names within the reading column, deepen their fill on hover and retain the signal focus ring. Plain `Agent:` and `Run:` label prefixes become the type icon visually and remain available to assistive technology. These references navigate within Console, preserving query parameters and fragments. Findings explanations, suggestions, limitations and reviewer notes use the same compact treatment for every Markdown link, including explicit image-opening links; other destinations use a globe and external-link arrow while keeping their existing navigation behavior. Outside Findings, other Markdown destinations retain ordinary link treatment. Interface resource links stay neutral.

Main page arranges project posters in a draggable, wheel-operated perspective ring above a seated ASCII figure. The front cover is largest, its two neighbours recede, and the rear covers are soft. Arrow buttons and arrow keys step between covers. A pure white backdrop carries fine ASCII stardust across the full page. A diagonal Milky Way has a dense blue-pink core, a winding dust lane and diffuse edges. Its colored grains drift and shimmer gently. Pointer movement sends three local blue-pink crests through the existing glyphs, then the highlights fade out. Each project uses a 537:339 landscape paper folder with a right-hand tab, a warm kraft back with fine, low-contrast grain and a layered ivory paper pocket with thin cut edges. A compact dot-matrix typeface labels the project and signed-in user above the stack, with a one-line brief below. Every distinct project image or video has a white instant-photo frame in a bounded, irregular stack. Empty folders retain a dashed placeholder. Run-sourced images follow the project label on their session. Files added in the preview upload to workspace assets, with folder membership saved per workspace and user in the current browser. Directly below the scene, the borderless composer follows the centred poster with a project-specific example and a separate draft per project. Keep working continues the project conversation with its existing Agent. A new conversation defaults to Composer, falling back to the first available conversation Agent. With zero Agents, a text draft can open locally. Follow-ups append a brief to the canvas bound to that thread and focus it through the existing entry transition. Canvases are scoped to the signed-in user and workspace in local browser storage. Waiting runs link to their approval request and follow its resumed run. The canvas uses a dot grid, draggable nodes, black connections, zoom controls and a bottom-right minimap. The Agent branch is dashed while its run is active. Patch cords with individual bends, loose loops and damped movement wrap tangentially into a small, softly lit ball behind the figure’s head. Its windings carry the muted colours of their leads, and the complete coil and its signal show through the gaps between the foreground ASCII facial strokes on the figure’s head. Once the carousel settles on a new cover, one fine, slow pulse travels down its cable in the cover colour and continues briefly along its winding inside the knot. The signal is suppressed for reduced motion. Nearby characters scatter under the pointer and settle when it leaves. Reduced motion keeps the stars and figure still and makes orbit changes immediate.

The add menu offers text, image, video and audio generation nodes. Clicking one opens its own Agent composer below the node. Dragging an output port onto empty canvas opens the same node choices at the release point. Choosing a type creates and connects the node in one undo step and opens its composer. Dismissing the menu leaves the graph untouched. Direct upstream text and media appear as reference chips and accompany the next submission. In node composers, the add-materials button sits beside the model picker. The node reuses its conversation agent or defaults to the workspace composer. Node requests and their outputs stay attached to that node. Imported media are selectable references. Notes and comments are standalone annotations with no ports or edges. The bottom canvas Agent reads the board and can add typed nodes, revise text and connect nodes. Its conversation is separate from node conversations. Closing and switching composers preserves drafts during the canvas visit.

Home and canvas Agent inputs support inline image references at the caret. The mention menu prioritizes the active project or canvas before workspace images. On home, typing @ opens image suggestions and access to library multi-selection. The canvas add menu supports library multi-select, canvas picking and local uploads. Small neutral thumbnail chips preview on hover or focus. Messages retain the order of text and referenced assets by ID. Removing a draft reference does not delete its source.

Canvas media and Agent nodes expose a contextual creative workflow dialog. Incoming media connections supply workspace asset references to an Agent run. Image variants branch from their original, video uses a first and optional last frame, and the repaint brush masks a region at the original image resolution. Local generation uses ComfyUI on loopback port 8188. Each accepted job stores its receipt on the canvas and collects its outputs when that canvas is open. Personal workflow templates store the prompt, action, model selection and aspect ratio for a new canvas in the same browser and workspace.

## Page Anatomy

| Surface      | Composition                                                                                                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List         | Nested back link → title/count and primary action → one-line summary → search/filter/action toolbar → collection → count/pagination footer. Max width 1280px, top inset 32px, fluid side gutters 20–48px; reserve scrollbar space. Search is at most 300px. |
| Detail       | Back link → identity header with 44px image, name, status, edit, copyable key, summary and actions → underline tabs → content, optionally beside a 256px sticky rail. Max width 1280px; sections have 13px descriptions and 32px separation.                |
| Draft editor | Floating bottom-center save bar: pulse, Unsaved changes, consequence, optional note, Discard and Save. Autosave instead shows status beside its control.                                                                                                    |
| Settings     | Context navigation with search and Back to workspace; centered 1040px column. Aligned headings, outlined groups, left label/explanation, right control and internal hairlines. Headings sit outside groups, separated by whitespace.                        |
| Empty        | Centered 40px icon tile, 15px title, 13px explanation and one primary action; omit its duplicate in the header. No search matches uses a compact message and retains the toolbar.                                                                           |

Narrow pages keep reading width: actions wrap below the title; search and filters shrink or wrap without all becoming full-width. Header/toolbar controls remain 32px with 13px labels and usable touch targets. Skeletons retain these gutters and geometry.

## Collections

Use `ResourceTable` with page scrolling, never a nested fixed-height list. Keep toolbar and pagination outside its thin rounded frame. Header: light neutral fill, 40px height, 12px medium secondary text. Rows: 52–60px, hairline separation and 3–4% hover fill.

Identity leads with a 32px image, 14px medium name and one supporting line. Avatars inside resource icon tiles fill the tile and inherit its corner radius; glyph icons retain their inset. Other cells use 13px; timestamps and identifiers use 12px secondary. Numeric comparisons align right with tabular figures; timestamps align left. Trailing overflow actions remain available on touch. Picker rows replace images with checkboxes and place selected items first.

Search and filters cover the collection, never just the loaded page: query the server or fetch the complete collection if filtering locally. Long collections paginate with count and Previous/Next.

## Forms and Fields

Groups follow identity, connection/storage, behavior and advanced controls. Use a 15px medium heading outside a 12px-radius outline, 16px insets/field gaps and 24px between groups; narrow insets are 14px. One or two related fields need no extra heading. Nested groups add no frame; opening them preserves the draft.

| Field                                     | Layout                                                                                                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Single text value / short read-only value | Aligned label and control columns; description/validation beneath the control                                    |
| Boolean, choice or short number           | Label and explanation together at left, control centered at right; switches remain beside text on narrow screens |
| Long text / JSON                          | Label above, full writing width; borderless soft surface with bounded internal scroll                            |
| Choice trigger                            | Content width within readable bounds, one trailing chevron; long selected names truncate, menus may be wider     |

Labels are 13px medium; help is 12px secondary. Question-mark help controls sit immediately beside their labels, with both centered against the field control; they do not occupy the far edge of the label column. Validation names the correction without discarding input. Optional labels say “(optional)”; required fields have no asterisk. Schema fields use property names, not schema type names. Read-only long content retains its surface; short values have no box; model values retain brand, name and key.

Section titles, subsection titles and field labels use a 20px line height, with 1px between the title or label and its description. Adjacent action buttons do not increase the title line's height.

Disclosure headers and catalog rows keep their geometry on press; use color feedback without scaling. Embedded transcript disclosures retain an outlined boundary and 12px content insets.

Inputs are 32px (36px below `sm`) with 8px corners. Header/toolbars use 32px controls, section/footer actions 28px, extra-small icon buttons 24px; peers share heights. Compact filters omit the visible label column. Narrow layouts stack when controls cannot fit.

Use primary, outline, ghost and destructive button roles; a subordinate form submit uses outline. Save/Cancel stay right, staged Enabled left, connection feedback above. Menu actions have aligned icons; destructive actions sit last after a separator. Consequential deletion uses confirmation.

Segmented controls switch in-place modes, never navigation: soft track, elevated active segment, medium labels, no outline. Small is 28px/12px; default 32px/13px. Unavailable choices remain disabled rather than hidden.

## Dialogs and Provider Editors

Dialogs are 520px for standard forms, 640px for complex forms and 880px for comparisons; header type is 17px title/13px summary, with 16px field gaps. Keep step height stable, advanced controls disclosed and footer actions reachable. Catalog-first creation uses tiles or a searchable list, then a brand-marked setup step.

Ordinary Console modals dismiss from the topmost backdrop without activating the page or submitting. Pending requests continue independently of dismissal; operation-specific safety constraints remain in [Console behavior](console.md). Entry/exit uses 120ms ease-out opacity, without slide/scale; retain content until exit finishes. Reduced motion removes transitions.

Provider editors group Basic information, Credentials and Configuration, omitting empty groups. Credentials link to their issuing page; Saved/Not configured states expose Replace/Add without destroying saved values on cancellation. Optional non-secret settings disclose in place. Check connection feedback sits above Enabled (left) and Delete/Cancel/Save (right). Delete confirms the resource, shows actionable reference refusals and bounds environment-reference previews. OAuth has separate progress and recovery.

## Text Files and Diffs

Memory, Skill and candidate readers share one file workspace. Desktop has independently scrolling explorer and reader panes with a keyboard-resizable divider and an explorer collapse control. Narrow screens show the file list or the selected document with a Files back action. The keyboard tree has one roving tab stop and supports arrows, Home and End. A single compact path toolbar owns document identity and file actions; secondary actions use named icons with hover titles.

Source and complete before/after text load through a lazy, virtualized code reader. Long lines wrap by default with an explicit toggle; each unwrapped pane retains horizontal scrolling. Copy file uses the exact raw source. Blank lines, line endings and missing final newlines remain observable. Markdown source/preview is a file-reading choice, separate from Diff/File inspection. Diffs use aligned before/after panes when the reader has room and an inline comparison when narrow, with an explicit layout choice on wide readers. Quiet line numbers, change signs, semantic row backgrounds and stronger word-level highlights identify changes without color alone. Unchanged areas can collapse or expand; changing reading options preserves the reading position. Bounded history patches retain explicit omission markers rather than claiming complete content.

Candidate review occupies a dedicated full-height page. Status and whole-candidate Apply lead; task context, sequence details and destructive actions remain secondary. The explorer offers changed/all files, A/M/D status and reversible check-circle review marks. Previous/next file and previous/next change remain separate controls. The main apply action and destructive confirmations retain text labels. Full replacement lists target-only deletions, concurrent overwrites and restorations before acknowledgement.

## Conversation Rendering

### Chat

The compact session header contains identity, status, view switch and actions; session ID is copied from the actions menu. Narrow headers put view controls on a second line. The transcript is centered at 760px.

User messages are right-aligned soft bubbles. Agent prose sits beneath a small avatar and model/brand line with override count, opening captured configuration. Work, prose, notices and actions share the avatar's left edge. One quiet tool summary expands compact rows. Working uses the animated a13n mark at the next step; completed name lines show duration. Finished answers offer Copy and Create branch; waiting answers omit those actions.

### Debug

Debug is an execution log without avatars, bubbles or reply prose.

| Region       | Presentation                                                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run card     | Soft border, 12px radius and gap. Header: caret, 14px semibold name, status and secondary actions; actions become glyph-only when narrow. Closed cards retain input preview and duration. |
| Run figures  | Named start time to seconds, duration, calls, tokens, cache and cost; monospace values, identifier last                                                                                   |
| Log          | Faintly tinted 64px time gutter, steps and fixed cache/token/duration columns. Below 560px retain time, step and duration.                                                                |
| Agent line   | Name, monospace version, model/brand and override count, opening captured configuration; below 560px retain model and count                                                               |
| Input/output | Expand beneath their row; bound long content with fade and Show all. Output has Markdown/Raw and copy or structured rendering.                                                            |
| Step         | 13px category glyph, 13px medium name, secondary subject, monospace figures. Exceptions replace the glyph; completed steps add no status mark. Tool names may be monospace.               |
| Hierarchy    | Model requests contain emitted records, including replies, under 1px depth guides aligned to the parent glyph. Faint hairlines separate top-level entries.                                |
| Open record  | Selected band aligned beneath its name: 11px labels, elevated code, semantic patch colors, collapsed request summary; raw payloads use named dialogs                                      |

Lifecycle lines name outcome and reason; finished runs end with Run completed. Chat tool rows retain the same names, glyphs, subjects and inspectable detail. Debug inbox and wait answers use cards aligned with runs.

### Configuration, Recovery and Details

Captured configuration reuses the agent editor read-only, with agent/version/overrides above sections and Overridden badges on affected groups. Chat failures use a quiet danger notice with title, explanation and Error details; stopped runs use neutral tone. Earlier failures remain visible; only the latest stopped run offers Resubmit.

Run Details leads with agent/duration/timestamps; identifiers and trace links sit behind References. Usage is a model table on wide dialogs and labeled two-column figures when narrow. Policy, mounts, tools, lineage and raw metadata disclose quietly; attempts remain visible. Environment variables are static pairs with explicit empty states.

### Run Navigation and Composer

With multiple runs, Debug at widths ≥1000px uses a 1440px page and 240px sticky run index. Two-line entries show status, name, input excerpt and monospace cost/calls/duration columns. Sticky metric headings sort either way; Order restores chronology. The scrollbar appears on hover. Narrow layouts use a pinned previous/next/list pill. Earlier runs and Later runs are quiet full-width pagination rows with directional chevrons, also used in the narrow menu.

The floating composer has a borderless editor, left attachment/options and round right Send. Cmd/Ctrl+Enter sends; Enter and Shift+Enter insert newlines. Run options use one column with primary model fields and an instruction switch above collapsed groups. Expanded groups match Agent details; the instruction editor appears only when enabled. Changed options mark the composer with a dot. Keep Restore defaults left and Cancel/Apply right, with independent body scrolling.

## Navigation and Motion

The docked 232px creative sidebar places the workspace switcher above New, Search, Assets and Apps and templates. Radix tabs switch between personal canvases saved in this browser and accessible studio sessions in the current workspace. Expandable project folders open their canvases and conversations. The account menu stays at the bottom. The workspace and account menus use separate black-and-white illustrated fallback portraits when their saved images are unavailable. Below the account identity, appearance uses a labeled horizontal three-choice control with a soft track and elevated selected segment; Settings and Language follow below a separator. Selected fill and duotone icons identify the active item without changing text weight; expanded groups highlight their selected child. Hover uses 2% foreground in light mode, 3% in dark, weaker than selection and table headers.

The Apps and templates catalog opens on Product analysis. Category buttons filter the card grid, and search matches titles, descriptions and categories across the catalog. A card opens its editable session draft when the user has run access.

The Assets button in the creative sidebar and canvas toolbar opens a nonmodal panel from the bottom edge. Closing it returns focus to its trigger and preserves the current canvas or draft. Generation history groups run-sourced files by date. The Cinemap collection keeps references to selected assets in this browser for each user and workspace.

Settings lists Memories (standalone memory resources) before Memory spaces and marks the current resource link across list and detail pages. Sidebar logos, workspace/account avatars and navigation icons share one vertical centerline; trailing chevrons and header controls share another. Labels keep a common start edge regardless of icon size. The creative sidebar sits on the neutral window surface beside a rounded, inset content pane. Its top-left button slides the sidebar fully out of view or back into place. Cmd/Ctrl+B switches immediately outside editors and overlays. Reduced motion also makes the button switch immediately. At `md` (768px) and above, navigation and contextual settings stay alongside the content. Below `md`, an always-visible menu control opens the primary drawer or the contextual settings menu. JavaScript queries match CSS breakpoints with no gap. Content gutters remain fluid; increasing width never forces a table back to stacked rows. Routes, including settings, name themselves in the document title.

Disclosures and carets share 150ms ease-out motion. Buttons use slight press scaling (0.97) with pressed fill; reduced motion keeps only fill. Neither press nor selection moves neighboring content or changes type weight. Dialog motion remains opacity-only.
