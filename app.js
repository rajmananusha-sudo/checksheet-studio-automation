(function () {
  const STORAGE_KEY = "civil-checksheet-studio-v1";
  const PHOTO_DB_NAME = "civil-checksheet-photo-store";
  const PHOTO_DB_VERSION = 1;
  const PHOTO_STORE_NAME = "photos";
  const PHOTO_PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'%3E%3Crect width='640' height='480' fill='%23e2e8f0'/%3E%3Cpath d='M188 304l74-86 58 68 42-48 90 104H188z' fill='%2394a3b8'/%3E%3Ccircle cx='432' cy='162' r='34' fill='%23cbd5e1'/%3E%3C/svg%3E";
  const PHOTO_LIMIT = 4;
  const PERSONNEL_ENTRY_LIMIT = 8;
  const AIRTEL_HOTO_TEMPLATE_ID = "tpl-airtel-hoto-checklist";
  const REBOUND_HAMMER_TEMPLATE_ID = "tpl-rebound-hammer-checklist";
  const TEMPLATE_PHOTO_LIMITS = {
    "tpl-rfai-checklist": 1,
    "tpl-rfai-snags-checklist": 1,
    [REBOUND_HAMMER_TEMPLATE_ID]: 1,
    "tpl-curing-checklist": 1,
    "tpl-ptw-height": 1,
    "tpl-ptw-electrical": 1,
    "tpl-ptw-excavation": 1
  };
  const TEMPLATE_FIELD_OMISSIONS = {
    "tpl-rfai-checklist": ["audit_start_time", "audit_end_time"],
    "tpl-rfai-document-checklist": ["audit_start_time", "audit_end_time", "audit_engineer"],
    "tpl-rfai-snags-checklist": ["audit_start_time", "audit_end_time"]
  };
  const UPDATED_CONCRETE_GRADE_CRITERIA =
    "Mix Grade M20 (20 MPA); Ratio 1:1.5:3.\nMix Grade M25 (25MPA); Ratio 1:1:2";
  const C2_C3_CIVIL_TEMPLATE_IDS = new Set(["tpl-c2-civil-stage-audit-r1", "tpl-c3-civil-check-sheet-a-r1"]);
  const FOUNDATION_VOLUME_CHECKPOINT = {
    id: "6.6",
    item: "Foundation Concrete Volume & Cement Bags Consumed",
    criteria: "Foundation Concrete Volume (in Cubic M) and Total Number of Cement Bags Consumed (in Number).",
    inputLabel: "Actual Value"
  };
  const PTW_PHOTO_TEMPLATE_IDS = new Set([
    "tpl-electrical-and-earthing-acceptance-checksheet",
    "tpl-tower-check-sheet-a-r1-1"
  ]);
  const PTW_DAY_PHOTO_TEMPLATE_IDS = new Set([
    "tpl-c2-civil-stage-audit-r1",
    "tpl-tower-check-sheet-a-r1-1",
    "tpl-electrical-and-earthing-acceptance-checksheet"
  ]);
  const PTW_DAY_PHOTO_REQUIREMENTS = [
    {
      id: "ptw-day-1",
      title: "Day 1 PTW with Number",
      requirement: "Capture the Day 1 Permit to Work (PTW) document with its PTW number clearly legible.",
      descriptionLabel: "Day 1 PTW Number",
      limit: 1
    },
    {
      id: "ptw-day-2",
      title: "Day 2 PTW with Number",
      requirement: "Capture the Day 2 Permit to Work (PTW) document with its PTW number clearly legible.",
      descriptionLabel: "Day 2 PTW Number",
      limit: 1
    }
  ];
  const PTW_TEMPLATE_CONFIG = {
    "tpl-ptw-height": { activity: "Height" },
    "tpl-ptw-electrical": { activity: "Electrical" },
    "tpl-ptw-excavation": { activity: "Excavation" }
  };
  const PTW_COUNTRY_PREFIXES = {
    Uganda: "IIUL",
    Zambia: "IIZL",
    Nigeria: "IINL"
  };
  const CHECKLIST_GROUPS = [
    { function: "New Build", team: "QA", workstream: "Casting", templateIds: ["tpl-c2-civil-stage-audit-r1"] },
    {
      function: "New Build",
      team: "QA",
      workstream: "RFAI",
      templateIds: [
        "tpl-tower-check-sheet-a-r1-1",
        "tpl-electrical-and-earthing-acceptance-checksheet",
        "tpl-inventory-list",
        "tpl-diesel-generator-acceptance-check-sheet",
        "tpl-smps-acceptance-checksheet",
        "tpl-sps-ats-acceptance-checksheet",
        "tpl-rfai-document-checklist",
        "tpl-rfai-snags-checklist",
        "tpl-rfai-checklist",
        "tpl-rebound-hammer-checklist",
        "tpl-li-ion-bb-acceptance-checklist"
      ]
    },
    {
      function: "New Build",
      team: "QA",
      workstream: "FAT",
      templateIds: ["tpl-c4-stage-boundary-wall-checksheet", "tpl-solar-acceptance-checksheet"]
    },
    {
      function: "New Build",
      team: "QA",
      workstream: "Grid",
      templateIds: ["tpl-site-electrification-acceptance-checksheet"]
    },
    {
      function: "New Build",
      team: "Deployment",
      workstream: "",
      templateIds: [
        "tpl-c3-civil-check-sheet-a-r1",
        "tpl-curing-checklist",
        "tpl-site-kickoff-form-indus-infra-uganda",
        "tpl-rtp-pole-check-sheet-a-r1"
      ]
    },
    {
      function: "New Build",
      team: "PTW",
      workstream: "",
      templateIds: ["tpl-ptw-height", "tpl-ptw-electrical", "tpl-ptw-excavation"]
    },
    { function: "O&M", team: "", workstream: "", templateIds: ["tpl-airtel-hoto-checklist"] }
  ];
  const QA_WORKSTREAMS = ["Casting", "RFAI", "FAT", "Grid"];
  const PTW_MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const IN_TIME_PHOTO_TITLE = "Photograph 1 - In Time Photo & Site Safety";
  const IN_TIME_PTW_PHOTO_TITLE = "Photograph 1 - In Time Photo, Site Safety & PTW Number";
  const IN_TIME_PHOTO_REQUIREMENT =
    "In Time Photo: capture audit engineer/supervisor selfie with clear site/work-area background at audit start time. Site Safety Photos: capture PPE compliance, barricading/signage, safe access, and work-area readiness.";
  const IN_TIME_PTW_PHOTO_REQUIREMENT = `${IN_TIME_PHOTO_REQUIREMENT} PTW Number: capture the applicable Permit To Work (PTW) number/document clearly and mention the PTW number in caption/remarks.`;
  const STATUS_OPTIONS = ["Pending", "OK", "Not OK", "N/A"];
  const STANDARD_SITE_FIELDS = [
    { id: "indus_id", label: "Indus ID", type: "text", required: true },
    { id: "site_id", label: "Site ID", type: "text", required: true },
    { id: "site_name", label: "Site Name", type: "text", required: true },
    { id: "country", label: "Country", type: "select", options: ["Uganda", "Zambia", "Nigeria"], required: true },
    { id: "tower_height", label: "Tower Height", type: "text" },
    { id: "site_type", label: "Site Type", type: "select", options: ["GBT", "RTT", "RTP", "RTM", "GBM"], required: true },
    { id: "build_partner", label: "Build Partner", type: "text" },
    {
      id: "quality_agency",
      label: "Quality Agency",
      type: "select",
      options: ["Self Certified"],
      allowOther: true,
      otherLabel: "Enter agency name",
      required: true
    },
    { id: "audit_engineer", label: "Audit Engineer", type: "text", required: true },
    { id: "audit_date", label: "Date of Audit", type: "date", required: true },
    { id: "audit_start_time", label: "Audit Start Time", type: "time" },
    { id: "audit_end_time", label: "Audit End Time", type: "time" }
  ];

  const defaultTemplate = {
    id: "tpl-c2-civil-stage-audit-r1",
    name: "Civil Installation (C-2) Stage Audit Check Sheet",
    revision: "R1",
    source: "C1 & C2 Civil Check Sheet-A R1.xlsx",
    siteFields: [
      { id: "site_id_name", label: "Site ID / Name", type: "text", required: true },
      { id: "country", label: "Country", type: "text" },
      { id: "tower_height", label: "Tower Height", type: "text" },
      { id: "foundation_design", label: "Foundation Design / Drawing Ref", type: "text" },
      { id: "build_partner", label: "Build Partner (TSP)", type: "text" },
      { id: "audit_engineer", label: "Audit Engineer", type: "text", required: true },
      { id: "audit_date", label: "Audit Date", type: "date", required: true },
      { id: "supervisor", label: "Supervisor / Site Contact", type: "text" },
      { id: "weather", label: "Weather", type: "text" }
    ],
    sections: [
      {
        id: "site-planning",
        title: "1. Site Planning & Preliminary Checks",
        description: "Verification of site design, safety parameters, and administrative approvals.",
        items: [
          {
            id: "1.1",
            item: "Design Compliance",
            criteria:
              "Foundation design matches the SBC report (e.g., Value 20) and Wind Zone (e.g., 140 KMPH).",
            inputLabel: "Remarks"
          },
          {
            id: "1.2",
            item: "Approved Layout",
            criteria: "Planning approved drawing and site layout are available on-site.",
            inputLabel: "Remarks"
          },
          {
            id: "1.3",
            item: "Site Elevation",
            criteria:
              "Site level is above the Natural Ground Level (NGL) or road level per recommendation.",
            inputLabel: "Remarks"
          },
          {
            id: "1.4",
            item: "Safety Clearance",
            criteria: "No High Tension (HT) lines are passing near the tower area.",
            inputLabel: "Remarks"
          },
          {
            id: "1.5",
            item: "Weather Readiness",
            criteria: "Casting is not being performed during rain or poor weather conditions.",
            inputLabel: "Remarks"
          }
        ]
      },
      {
        id: "material-quality",
        title: "2. Material Quality Assurance",
        description: "Verification of raw material specifications and visual integrity.",
        items: [
          {
            id: "2.1",
            item: "Steel Specifications",
            criteria: "Approved Make: ; Grade: Fe550 (or approved equivalent).",
            inputLabel: "Remarks"
          },
          {
            id: "2.2",
            item: "Cement Grade",
            criteria: "Approved Make; Grade: OPC (53); Check manufacturing date and quantity.",
            inputLabel: "Remarks"
          },
          {
            id: "2.3",
            item: "Aggregates (Stone)",
            criteria:
              "Coarse aggregates are free from impurities; size/shape are visually verified.",
            inputLabel: "Remarks"
          },
          {
            id: "2.4",
            item: "Aggregates (Sand)",
            criteria: "Fine aggregates are free from impurities (visual check).",
            inputLabel: "Remarks"
          },
          {
            id: "2.5",
            item: "Water Quality",
            criteria:
              "Water is free from injurious amounts of oils, acids, or organic matter.",
            inputLabel: "Remarks"
          }
        ]
      },
      {
        id: "structural-framework",
        title: "3. Structural Framework (Reinforcement & Shuttering)",
        description: 'Ensuring the steel "skeleton" and molds are structurally sound.',
        items: [
          {
            id: "3.1",
            item: "Reinforcement Detail",
            criteria:
              "Steel size, numbers, placement, and spacing must be as per the Bar Bending Schedule (BBS) in the drawing.",
            inputLabel: "Remarks"
          },
          {
            id: "3.2",
            item: "Stirrups/Rings",
            criteria:
              "Steel size, numbers, placement, and spacing must be as per the Bar Bending Schedule (BBS) in the drawing.",
            inputLabel: "Remarks"
          },
          {
            id: "3.3",
            item: "Shuttering Quality",
            criteria: "Steel plates utilized; tightened, straight, and properly aligned.",
            inputLabel: "Remarks"
          },
          {
            id: "3.4",
            item: "Release Agent",
            criteria: "Shuttering oil applied uniformly to all internal surfaces.",
            inputLabel: "Remarks"
          },
          {
            id: "3.5",
            item: "Clear Cover",
            criteria:
              "Precast cover blocks used; clear cover maintained between steel and shuttering.",
            inputLabel: "Remarks"
          }
        ]
      },
      {
        id: "civil-geometry",
        title: "4. Civil Geometry & Earthwork",
        description: "Audit of precise measurements and column positioning.",
        items: [
          {
            id: "4.1",
            item: "Base Preparation",
            criteria: "PCC thickness and base treatment (e.g., sand bed/rubble) per drawing.",
            inputLabel: "Actual Value"
          },
          {
            id: "4.2",
            item: "Column Distance (A)",
            criteria: "Center-to-center distance of column position (Side A).",
            inputLabel: "Actual Value"
          },
          {
            id: "4.3",
            item: "Column Distance (B)",
            criteria: "Center-to-center distance of column position (Side B).",
            inputLabel: "Actual Value"
          },
          {
            id: "4.4",
            item: "Column Distance (C)",
            criteria: "Center-to-center distance of column position (Side C).",
            inputLabel: "Actual Value"
          }
        ]
      },
      {
        id: "concrete-casting",
        title: "5. Concrete Casting & Quality Control",
        description: "Technical execution of the RCC phase and final finishing.",
        items: [
          {
            id: "5.1",
            item: "Concrete Grade",
            criteria: UPDATED_CONCRETE_GRADE_CRITERIA,
            inputLabel: "Remarks"
          },
          {
            id: "5.2",
            item: "Workability (Slump)",
            criteria:
              "Consistently achieved value (e.g., 80mm) at start, middle, and end of casting.",
            inputLabel: "Remarks"
          },
          {
            id: "5.3",
            item: "Water-Cement Ratio",
            criteria:
              "Liters of water per bag of cement used to achieve slump (e.g., 30L).",
            inputLabel: "Remarks"
          },
          {
            id: "5.4",
            item: "Mechanical Mixing",
            criteria:
              "Mechanical mixture machine and vibrator used during the entire process.",
            inputLabel: "Remarks"
          },
          {
            id: "5.5",
            item: "Pouring Technique",
            criteria:
              "Concrete not dropped from a height >1.5m; no aggregate segregation observed.",
            inputLabel: "Remarks"
          }
        ]
      },
      {
        id: "post-concreting",
        title: "6. Post Concreting & Foundation Finish",
        description: "Technical execution of the RCC phase and final finishing.",
        items: [
          {
            id: "6.1",
            item: "Concrete Pouring",
            criteria:
              "Concrete pouring is carried out strictly as per the approved drawing and specification requirements.",
            inputLabel: "Remarks"
          },
          {
            id: "6.2",
            item: "No Voids",
            criteria:
              "During concreting, the vibrator is used adequately to ensure proper compaction and to prevent voids or segregation of concrete.",
            inputLabel: "Remarks"
          },
          {
            id: "6.3",
            item: "No Bleeding",
            criteria:
              "No visible water film, laitance, or surface bleeding is observed during or after pouring, ensuring uniformity and strength of the concrete.",
            inputLabel: "Remarks"
          },
          {
            id: "6.4",
            item: "Final Finish",
            criteria: "Foundation finished with a natural smooth surface post-completion.",
            inputLabel: "Remarks"
          },
          {
            id: "6.5",
            item: "Curing",
            criteria:
              "Curing initiated immediately after final setting; curing maintained continuously for a minimum of 14 days (or as per specification) using approved methods such as ponding, wet hessian cloth, or curing compound.",
            inputLabel: "Remarks"
          },
          {
            ...FOUNDATION_VOLUME_CHECKPOINT
          }
        ]
      }
    ],
    photoRequirements: [
      {
        id: "photo-site-readiness-team",
        title: IN_TIME_PHOTO_TITLE,
        requirement: IN_TIME_PHOTO_REQUIREMENT,
        limit: PHOTO_LIMIT
      },
      {
        id: "photo-civil-measurements",
        title: "Civil Measurements",
        requirement:
          "Photographs 2 & 3. Use a measuring tape to show the center-to-center distance of columns/templates and the depth of the column for casting.",
        limit: PHOTO_LIMIT
      },
      {
        id: "photo-material-compliance",
        title: "Material Compliance",
        requirement:
          "Photographs 4 & 5. Clear close-ups of the cement bags (showing make, grade, and mfg date) and the total quantity of material available on-site.",
        limit: PHOTO_LIMIT
      },
      {
        id: "photo-steel-reinforcement",
        title: "Steel Reinforcement",
        requirement:
          "Photographs 6 & 7. Visual evidence of the stirrup diameter, center-to-center distance, and the number of steel rods in the column legs.",
        limit: PHOTO_LIMIT
      },
      {
        id: "photo-workability-test",
        title: "Workability Test",
        requirement:
          "Photograph 8. The slump cone and tamping rod with a tape measure showing the slump value (e.g., 80mm) to verify mix consistency.",
        limit: PHOTO_LIMIT
      },
      {
        id: "photo-shuttering-cover",
        title: "Shuttering & Cover",
        requirement:
          "Photographs 9 & 10. Visual confirmation of shuttering alignment, tightness, oil application, and precast blocks maintaining clear cover.",
        limit: PHOTO_LIMIT
      },
      {
        id: "photo-casting-execution",
        title: "Casting Execution",
        requirement:
          "Photograph 11. Action shot of the concrete being poured via chute and the application of a mechanical vibrator.",
        limit: PHOTO_LIMIT
      },
      {
        id: "photo-final-structural-finish",
        title: "Final Structural Finish",
        requirement:
          'Photograph 12. An "out-time" selfie of the audit engineer with the completed, smooth-finished foundation background.',
        limit: PHOTO_LIMIT
      }
    ]
  };

  let state = loadState();
  let activeTab = "fill";
  let activeFillSubtab = "entry";
  let latestAiAuditCache = new Map();
  let editingTemplateId = null;
  let photoDbPromise = null;
  const photoSrcCache = new Map();
  const checklistSelection = { function: "", team: "", workstream: "" };

  const els = {};

  document.addEventListener("DOMContentLoaded", () => {
    cacheElements();
    bindShellEvents();
    registerServiceWorker();
    if (!state.activeSubmissionId || !state.submissions.some((s) => s.id === state.activeSubmissionId)) {
      const firstTemplate = state.templates[0]?.id || defaultTemplate.id;
      createSubmission(firstTemplate);
    }
    const startApp = () => {
      activeTab = "fill";
      render();
      requestPersistentStorage();
      migrateLegacyPhotoBodies();
    };
    if (window.ChecksheetAutomation) {
      window.ChecksheetAutomation.initAuth(startApp);
    } else {
      startApp();
    }
  });

  function cacheElements() {
    els.navButtons = Array.from(document.querySelectorAll(".nav-button"));
    els.views = Array.from(document.querySelectorAll(".view"));
    els.templateSelect = document.getElementById("template-select");
    els.checklistFunction = document.getElementById("checklist-function");
    els.checklistTeam = document.getElementById("checklist-team");
    els.checklistTeamField = document.getElementById("checklist-team-field");
    els.checklistWorkstream = document.getElementById("checklist-workstream");
    els.checklistWorkstreamField = document.getElementById("checklist-workstream-field");
    els.checklistEmptyState = document.getElementById("checklist-empty-state");
    els.newAuditBtn = document.getElementById("new-audit-btn");
    els.saveDraftBtn = document.getElementById("save-draft-btn");
    els.exportPdfBtn = document.getElementById("export-pdf-btn");
    els.exportExcelBtn = document.getElementById("export-excel-btn");
    els.auditMeta = document.getElementById("audit-meta");
    els.auditSummary = document.getElementById("audit-summary");
    els.checklistSections = document.getElementById("checklist-sections");
    els.sidebarReportName = document.getElementById("sidebar-report-name");
    els.sidebarMetrics = document.getElementById("sidebar-metrics");
    els.templateFile = document.getElementById("template-file");
    els.importTemplateBtn = document.getElementById("import-template-btn");
    els.blankTemplateBtn = document.getElementById("blank-template-btn");
    els.templateList = document.getElementById("template-list");
    els.templateEditor = document.getElementById("template-editor");
    els.templateJson = document.getElementById("template-json");
    els.closeTemplateEditor = document.getElementById("close-template-editor");
    els.formatTemplateJson = document.getElementById("format-template-json");
    els.saveTemplateJson = document.getElementById("save-template-json");
    els.reportSearch = document.getElementById("report-search");
    els.reportsList = document.getElementById("reports-list");
    els.serverSubmissionsList = document.getElementById("server-submissions-list");
    els.fillSubtabs = Array.from(document.querySelectorAll("[data-fill-subtab]"));
    els.fillPaneEntry = document.getElementById("fill-pane-entry");
    els.fillPaneFinal = document.getElementById("fill-pane-final");
    els.finalSubtabBadge = document.getElementById("final-subtab-badge");
    els.finalStepCtaBox = document.getElementById("final-step-cta-box");
    els.goFinalSubmitBtn = document.getElementById("go-final-submit-btn");
    els.adminPanelContent = document.getElementById("admin-panel-content");
    els.printRoot = document.getElementById("print-root");
  }

  function bindShellEvents() {
    els.navButtons.forEach((button) => {
      button.addEventListener("click", () => {
        activeTab = button.dataset.tab;
        render();
      });
    });

    els.fillSubtabs.forEach((button) => {
      button.addEventListener("click", () => {
        activeFillSubtab = button.dataset.fillSubtab;
        renderFill();
      });
    });

    els.goFinalSubmitBtn?.addEventListener("click", () => {
      persistActiveSubmission(false);
      activeFillSubtab = "final";
      renderFill();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    els.templateSelect.addEventListener("change", () => {
      if (!els.templateSelect.value) return;
      createSubmission(els.templateSelect.value);
      activeFillSubtab = "entry";
      renderFill();
      renderSidebar();
    });

    els.newAuditBtn.addEventListener("click", () => {
      if (!els.templateSelect.value) return;
      createSubmission(els.templateSelect.value);
      activeFillSubtab = "entry";
      renderFill();
      renderSidebar();
    });

    els.checklistFunction.addEventListener("change", () => {
      checklistSelection.function = els.checklistFunction.value;
      checklistSelection.team = "";
      checklistSelection.workstream = "";
      renderChecklistPicker();
    });
    els.checklistTeam.addEventListener("change", () => {
      checklistSelection.team = els.checklistTeam.value;
      checklistSelection.workstream = "";
      renderChecklistPicker();
    });
    els.checklistWorkstream.addEventListener("change", () => {
      checklistSelection.workstream = els.checklistWorkstream.value;
      renderChecklistPicker();
    });

    els.saveDraftBtn.addEventListener("click", () => {
      persistActiveSubmission(true);
    });

    els.exportPdfBtn.addEventListener("click", async () => {
      const submission = getActiveSubmission();
      if (!submission || !validateSubmissionForExport(submission)) return;
      persistActiveSubmission();
      await printSubmissionPdf(submission);
    });

    els.exportExcelBtn.addEventListener("click", () => {
      const submission = getActiveSubmission();
      if (!submission || !validateSubmissionForExport(submission)) return;
      persistActiveSubmission();
      exportSubmissionExcel(submission);
    });

    els.importTemplateBtn.addEventListener("click", () => els.templateFile.click());
    els.templateFile.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        const template = await importTemplateFile(file);
        state.templates.push(normalizeTemplate(template));
        saveState();
        activeTab = "templates";
        render();
        toast("Template imported.");
      } catch (error) {
        alert(error.message || "Could not import this template.");
      } finally {
        els.templateFile.value = "";
      }
    });

    els.blankTemplateBtn.addEventListener("click", () => {
      const name = prompt("Template name", "New Civil Checksheet");
      if (!name) return;
      const template = normalizeTemplate({
        id: uid("tpl"),
        name,
        revision: "Draft",
        siteFields: defaultTemplate.siteFields,
        sections: [
          {
            id: "section-1",
            title: "1. New Section",
            description: "",
            items: [
              {
                id: "1.1",
                item: "New checkpoint",
                criteria: "Define the requirement or acceptance criteria.",
                inputLabel: "Remarks"
              }
            ]
          }
        ],
        photoRequirements: []
      });
      state.templates.push(template);
      saveState();
      openTemplateEditor(template.id);
      render();
    });

    els.closeTemplateEditor.addEventListener("click", () => {
      editingTemplateId = null;
      els.templateEditor.classList.add("hidden");
    });

    els.formatTemplateJson.addEventListener("click", () => {
      try {
        els.templateJson.value = JSON.stringify(JSON.parse(els.templateJson.value), null, 2);
      } catch {
        alert("The JSON is not valid yet.");
      }
    });

    els.saveTemplateJson.addEventListener("click", () => {
      if (!editingTemplateId) return;
      try {
        const next = normalizeTemplate(JSON.parse(els.templateJson.value));
        next.id = editingTemplateId;
        const index = state.templates.findIndex((template) => template.id === editingTemplateId);
        state.templates[index] = next;
        saveState();
        renderTemplates();
        toast("Template saved.");
      } catch (error) {
        alert(error.message || "Template JSON could not be saved.");
      }
    });

    els.reportSearch.addEventListener("input", renderReports);
  }

  function loadState() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      const storedTemplates = Array.isArray(stored.templates) ? stored.templates : [];
      const builtInTemplates = getBuiltInTemplates();
      const builtInIds = new Set(builtInTemplates.map((template) => template.id));
      const customTemplates = storedTemplates.filter((template) => !builtInIds.has(template.id));
      return {
        templates: [...builtInTemplates, ...customTemplates],
        submissions: Array.isArray(stored.submissions) ? stored.submissions : [],
        activeSubmissionId: stored.activeSubmissionId || null
      };
    } catch {
      return { templates: getBuiltInTemplates(), submissions: [], activeSubmissionId: null };
    }
  }

  function getBuiltInTemplates() {
    const externalTemplates =
      Array.isArray(window.CHECKSHEET_TEMPLATES) && window.CHECKSHEET_TEMPLATES.length
        ? window.CHECKSHEET_TEMPLATES
        : [defaultTemplate];
    return externalTemplates.map((template) => normalizeTemplate(template));
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      alert(
        "This browser could not store the draft. Photos now use offline browser storage, but this phone may still be full. Please remove a few old photos or clear space and try again."
      );
      throw error;
    }
  }

  async function migrateLegacyPhotoBodies() {
    const legacyPhotos = [];
    state.submissions.forEach((submission) => {
      getPhotoBuckets(submission).forEach((bucket) => {
        bucket.forEach((photo) => {
          if (photo?.src) legacyPhotos.push(photo);
        });
      });
    });
    if (!legacyPhotos.length) return;

    let changed = false;
    for (const photo of legacyPhotos) {
      const storageKey = getPhotoStorageKey(photo) || uid("photo");
      try {
        await putPhotoSrc(storageKey, photo.src);
        photoSrcCache.set(storageKey, photo.src);
        photo.id = storageKey;
        photo.storageKey = storageKey;
        photo.storage = "indexedDB";
        delete photo.src;
        changed = true;
      } catch {
        photo.storage = "inline";
      }
    }

    if (changed) {
      saveState();
      render();
      toast("Photo storage upgraded for this browser.");
    }
  }

  function getPhotoBuckets(submission) {
    return [
      ...Object.values(submission?.itemResponses || {}).map((response) => response.photos || []),
      ...Object.values(submission?.photoEvidence || {}).map((evidence) => evidence.photos || [])
    ];
  }

  function render() {
    els.navButtons.forEach((button) => button.classList.toggle("active", button.dataset.tab === activeTab));
    els.views.forEach((view) => view.classList.toggle("active", view.id === `view-${activeTab}`));

    if (activeTab === "fill") renderFill();
    if (activeTab === "templates") renderTemplates();
    if (activeTab === "reports") renderReports();
    if (activeTab === "admin" && window.ChecksheetAutomation) {
      window.ChecksheetAutomation.renderAdminPanel(els.adminPanelContent, escapeHtml, escapeAttr, toast);
    }
    renderSidebar();
    refreshIcons();
  }

  function getChecklistGroup(templateId) {
    return CHECKLIST_GROUPS.find((group) => group.templateIds.includes(templateId)) || {
      function: "New Build",
      team: "Deployment",
      workstream: "",
      templateIds: []
    };
  }

  function getTemplatesForGroup(group) {
    if (group.function === "New Build" && group.team === "Deployment") {
      const mappedIds = new Set(group.templateIds);
      return [
        ...group.templateIds.map((id) => state.templates.find((template) => template.id === id)).filter(Boolean),
        ...state.templates.filter((template) => !CHECKLIST_GROUPS.some((item) => item.templateIds.includes(template.id)) && !mappedIds.has(template.id))
      ];
    }
    return group.templateIds
      .map((id) => state.templates.find((template) => template.id === id))
      .filter(Boolean);
  }

  function renderChecklistPicker(selectedTemplateId = "") {
    const selectedFunction = checklistSelection.function;
    const hasNewBuild = selectedFunction === "New Build";
    const hasTeam = hasNewBuild && Boolean(checklistSelection.team);
    const hasQa = hasTeam && checklistSelection.team === "QA";

    els.checklistFunction.innerHTML = [
      '<option value="">Select function</option>',
      '<option value="New Build">New Build</option>',
      '<option value="O&M">O&amp;M</option>'
    ].join("");
    els.checklistFunction.value = selectedFunction;

    els.checklistTeamField.classList.toggle("hidden", !hasNewBuild);
    els.checklistTeam.innerHTML = [
      '<option value="">Select team</option>',
      '<option value="QA">QA</option>',
      '<option value="Deployment">Deployment</option>',
      '<option value="PTW">PTW</option>'
    ].join("");
    els.checklistTeam.value = hasNewBuild ? checklistSelection.team : "";
    els.checklistTeam.disabled = !hasNewBuild;

    els.checklistWorkstreamField.classList.toggle("hidden", !hasQa);
    els.checklistWorkstream.innerHTML = [
      '<option value="">Select workstream</option>',
      ...QA_WORKSTREAMS.map((workstream) => `<option value="${escapeAttr(workstream)}">${escapeHtml(workstream)}</option>`)
    ].join("");
    els.checklistWorkstream.value = hasQa ? checklistSelection.workstream : "";
    els.checklistWorkstream.disabled = !hasQa;

    let group = null;
    if (selectedFunction === "O&M") {
      group = CHECKLIST_GROUPS.find((item) => item.function === "O&M");
    } else if (checklistSelection.team === "Deployment") {
      group = CHECKLIST_GROUPS.find((item) => item.function === "New Build" && item.team === "Deployment");
    } else if (checklistSelection.team === "PTW") {
      group = CHECKLIST_GROUPS.find((item) => item.function === "New Build" && item.team === "PTW");
    } else if (hasQa && checklistSelection.workstream) {
      group = CHECKLIST_GROUPS.find(
        (item) => item.function === "New Build" && item.team === "QA" && item.workstream === checklistSelection.workstream
      );
    }

    const matchingTemplates = group ? getTemplatesForGroup(group) : [];
    els.templateSelect.innerHTML = [
      '<option value="">Select checklist</option>',
      ...matchingTemplates.map((template) =>
        `<option value="${escapeAttr(template.id)}">${escapeHtml(template.name)}</option>`
      )
    ].join("");
    els.templateSelect.value = selectedTemplateId && matchingTemplates.some((template) => template.id === selectedTemplateId)
      ? selectedTemplateId
      : "";
    els.templateSelect.disabled = matchingTemplates.length === 0;
    els.newAuditBtn.disabled = !els.templateSelect.value;

    if (matchingTemplates.length) {
      els.checklistEmptyState.textContent = "";
      els.checklistEmptyState.classList.add("hidden");
    } else {
      const message = selectedFunction === "O&M"
        ? "No O&M checklists are assigned yet."
        : !selectedFunction
          ? "Select a function to view its checklists."
          : !checklistSelection.team
            ? "Select QA, Deployment, or PTW."
            : hasQa && !checklistSelection.workstream
              ? "Select a QA workstream."
              : "No checklists are assigned to this group yet.";
      els.checklistEmptyState.textContent = message;
      els.checklistEmptyState.classList.remove("hidden");
    }
  }

  function renderFill() {
    const submission = getActiveSubmission() || createSubmission(state.templates[0].id);
    ensureSubmissionShape(submission);
    const template = submission.templateSnapshot;
    const indusIdField = template.siteFields.find(isIndusIdField);
    const supportsMetadataPrefill = Boolean(indusIdField);
    const metadataPrefill = supportsMetadataPrefill && submission.meta[indusIdField.id]
      ? prefillSiteMetadataFromSavedReports(submission, submission.meta[indusIdField.id])
      : null;

    const activeGroup = getChecklistGroup(submission.templateId);
    checklistSelection.function = activeGroup.function;
    checklistSelection.team = activeGroup.team;
    checklistSelection.workstream = activeGroup.workstream;
    renderChecklistPicker(submission.templateId);

    const siteFieldsHeading = template.siteFieldsHeading
      ? `<h4 class="field-grid-heading">${escapeHtml(template.siteFieldsHeading)}</h4>`
      : "";
    els.auditMeta.innerHTML = siteFieldsHeading + template.siteFields
      .map((field) => renderMetaField(field, submission.meta[field.id] || ""))
      .join("") + (supportsMetadataPrefill
        ? `<p class="field-status" data-metadata-prefill-status role="status" aria-live="polite">${escapeHtml(metadataPrefill ? metadataPrefillMessage(metadataPrefill) : "Enter an Indus ID to check for saved site details.")}</p>`
        : "");

    (metadataPrefill?.filledFieldIds || []).forEach((fieldId) => {
      const input = Array.from(els.auditMeta.querySelectorAll("[data-meta]")).find((item) => item.dataset.meta === fieldId);
      input?.closest(".field-control")?.classList.add("field-control-prefilled");
    });
    if (metadataPrefill?.filledCount) persistActiveSubmission(false);

    els.auditMeta.querySelectorAll("[data-meta]").forEach((input) => {
      const isPtwNumberPart = PTW_TEMPLATE_CONFIG[template.id] && ["country", "tsp_name", "ptw_serial"].includes(input.dataset.meta);
      const eventName = input.tagName === "SELECT" || isPtwNumberPart ? "change" : "input";
      input.addEventListener(eventName, () => {
        input.closest(".field-control")?.classList.remove("field-control-prefilled");
        updateMetaField(submission, input);
      });
      if (isIndusIdField(template.siteFields.find((field) => field.id === input.dataset.meta))) {
        input.addEventListener("change", () => {
          const result = prefillSiteMetadataFromSavedReports(submission, input.value);
          applyMetadataPrefillToForm(result, template);
          const status = els.auditMeta.querySelector("[data-metadata-prefill-status]");
          if (status) status.textContent = metadataPrefillMessage(result);
          persistActiveSubmission(false);
          renderSidebar();
        });
      }
    });

    els.auditMeta.querySelectorAll("[data-meta-other]").forEach((input) => {
      input.addEventListener("input", () => {
        const fieldId = input.dataset.metaOther;
        input.closest(".field-control")?.classList.remove("field-control-prefilled");
        submission.meta[fieldId] = input.value;
        updateSubmissionTitle(submission);
        persistActiveSubmission(false);
        renderSidebar();
      });
    });

    els.auditMeta.querySelectorAll("[data-personnel-field]").forEach((fieldElement) => {
      const fieldId = fieldElement.dataset.personnelField;
      const readRows = () => {
        const rows = Array.from(fieldElement.querySelectorAll("[data-person-row]")).map((row) => ({
          name: row.querySelector('[data-person-property="name"]')?.value || "",
          trained: row.querySelector('[data-person-property="trained"]')?.value || "",
          trainingName: row.querySelector('[data-person-property="trainingName"]')?.value || "",
          certificateNumber: row.querySelector('[data-person-property="certificateNumber"]')?.value || ""
        }));
        const legacyDetails = fieldElement.querySelector("[data-personnel-legacy]")?.value || "";
        if (legacyDetails && rows.length) rows[0].legacyDetails = legacyDetails;
        return rows;
      };
      const saveRows = () => {
        submission.meta[fieldId] = readRows();
        persistActiveSubmission(false);
      };

      fieldElement.querySelectorAll("[data-person-property]").forEach((input) => {
        input.addEventListener(input.tagName === "SELECT" ? "change" : "input", saveRows);
      });
      fieldElement.querySelector("[data-personnel-legacy]")?.addEventListener("input", saveRows);
      fieldElement.addEventListener("click", (event) => {
        const addButton = event.target.closest("[data-person-add]");
        if (addButton) {
          const rows = readRows();
          if (rows.length >= PERSONNEL_ENTRY_LIMIT) return;
          rows.push({ name: "", trained: "", trainingName: "", certificateNumber: "" });
          submission.meta[fieldId] = rows;
          persistActiveSubmission(false);
          renderFill();
          return;
        }
        const removeButton = event.target.closest("[data-person-remove]");
        if (!removeButton) return;
        const rows = readRows();
        if (rows.length <= 1) return;
        rows.splice(Number(removeButton.dataset.personIndex), 1);
        submission.meta[fieldId] = rows;
        persistActiveSubmission(false);
        renderFill();
      });
    });

    renderAuditSummary(submission);
    els.checklistSections.innerHTML = [
      ...template.sections.map((section) => renderSection(section, submission)),
      renderPhotoDocumentation(template, submission)
    ].join("");

    bindChecklistEvents(submission);
    hydratePhotoImages(els.checklistSections);
    updateFinalSubtabBadge(submission);
    els.fillSubtabs.forEach((btn) => btn.classList.toggle("active", btn.dataset.fillSubtab === activeFillSubtab));
    els.fillPaneEntry?.classList.toggle("hidden", activeFillSubtab !== "entry");
    els.fillPaneFinal?.classList.toggle("hidden", activeFillSubtab !== "final");
    if (activeFillSubtab === "final") {
      renderFinalSubmissionTab(submission);
    }
    refreshIcons();
  }

  function renderMetaField(field, value) {
    const type = field.type || "text";
    const required = field.required ? "required" : "";
    const readOnly = field.readOnly ? "readonly" : "";
    if (type === "personnel") return renderPersonnelMetaField(field, value);
    if (type === "select") {
      const options = field.options || [];
      const isOther = Boolean(field.allowOther && value && !options.includes(value));
      const selectedValue = isOther ? "__other__" : value;
      return `
        <div class="field-control">
          <label for="meta-${escapeAttr(field.id)}">${escapeHtml(field.label)}${
            field.required ? " *" : ""
          }</label>
          <select id="meta-${escapeAttr(field.id)}" data-meta="${escapeAttr(field.id)}" data-allow-other="${field.allowOther ? "true" : "false"}" ${required}>
            <option value="">Select ${escapeHtml(field.label)}</option>
            ${options
              .map(
                (option) =>
                  `<option value="${escapeAttr(option)}" ${selectedValue === option ? "selected" : ""}>${escapeHtml(option)}</option>`
              )
              .join("")}
            ${field.allowOther ? `<option value="__other__" ${isOther ? "selected" : ""}>Other</option>` : ""}
          </select>
          ${
            field.allowOther
              ? `<input class="other-input ${isOther ? "" : "hidden"}" data-meta-other="${escapeAttr(field.id)}" value="${escapeAttr(
                  isOther ? value : ""
                )}" placeholder="${escapeAttr(field.otherLabel || "Enter value")}" />`
              : ""
          }
        </div>
      `;
    }
    if (type === "textarea") {
      return `
        <div class="field-control">
          <label for="meta-${escapeAttr(field.id)}">${escapeHtml(field.label)}${field.required ? " *" : ""}</label>
          <textarea id="meta-${escapeAttr(field.id)}" data-meta="${escapeAttr(field.id)}" ${required} ${readOnly}>${escapeHtml(value)}</textarea>
        </div>
      `;
    }
    return `
      <div class="field-control">
        <label for="meta-${escapeAttr(field.id)}">${escapeHtml(field.label)}${
          field.required ? " *" : ""
        }</label>
        <input id="meta-${escapeAttr(field.id)}" data-meta="${escapeAttr(field.id)}" type="${escapeAttr(
          type
        )}" value="${escapeAttr(value)}" ${required} ${readOnly} />
      </div>
    `;
  }

  function normalizePersonnelRows(value) {
    if (typeof value === "string") {
      return value.trim()
        ? [{ name: "", trained: "", trainingName: "", certificateNumber: "", legacyDetails: value.trim() }]
        : [];
    }
    if (!Array.isArray(value)) return [];
    return value.map((person) => ({
      name: String(person?.name || ""),
      trained: String(person?.trained || ""),
      trainingName: String(person?.trainingName || ""),
      certificateNumber: String(person?.certificateNumber || ""),
      legacyDetails: String(person?.legacyDetails || "")
    }));
  }

  function renderPersonnelMetaField(field, value) {
    const people = normalizePersonnelRows(value);
    const displayRows = people.length ? people : [{ name: "", trained: "", trainingName: "", certificateNumber: "" }];
    const legacyDetails = people.map((person) => person.legacyDetails).filter(Boolean).join("\n");
    return `
      <div class="field-control personnel-control" data-personnel-field="${escapeAttr(field.id)}">
        <label>${escapeHtml(field.label)}</label>
        <div class="personnel-rows">
          ${displayRows.map((person, index) => `
            <div class="personnel-row" data-person-row>
              <div class="personnel-row-heading">
                <strong>Person ${index + 1}</strong>
                <button class="icon-button" type="button" data-person-remove data-person-index="${index}" aria-label="Remove person ${index + 1}" title="Remove person ${index + 1}" ${displayRows.length <= 1 ? "disabled" : ""}>
                  <i data-lucide="trash-2" aria-hidden="true"></i>
                </button>
              </div>
              <label class="personnel-input"><span>Name</span><input type="text" data-person-property="name" value="${escapeAttr(person.name)}" autocomplete="name" /></label>
              <label class="personnel-input"><span>Trained</span><select data-person-property="trained">
                <option value="">Select</option>
                <option value="Yes" ${person.trained === "Yes" ? "selected" : ""}>Yes</option>
                <option value="No" ${person.trained === "No" ? "selected" : ""}>No</option>
              </select></label>
              <label class="personnel-input"><span>Training Name</span><input type="text" data-person-property="trainingName" value="${escapeAttr(person.trainingName)}" /></label>
              <label class="personnel-input"><span>Training Certificate Number</span><input type="text" data-person-property="certificateNumber" value="${escapeAttr(person.certificateNumber)}" /></label>
            </div>
          `).join("")}
        </div>
        ${legacyDetails ? `
          <label class="personnel-legacy"><span>Previously entered personnel details</span><textarea data-personnel-legacy>${escapeHtml(legacyDetails)}</textarea></label>
        ` : ""}
        <button class="secondary-button personnel-add" type="button" data-person-add ${displayRows.length >= PERSONNEL_ENTRY_LIMIT ? "disabled" : ""}>
          <i data-lucide="user-round-plus" aria-hidden="true"></i>Add Person
        </button>
      </div>
    `;
  }

  function updateMetaField(submission, input) {
    const fieldId = input.dataset.meta;
    const otherInput = els.auditMeta.querySelector(`[data-meta-other="${fieldId}"]`);
    if (input.dataset.allowOther === "true") {
      const useOther = input.value === "__other__";
      if (otherInput) otherInput.classList.toggle("hidden", !useOther);
      submission.meta[fieldId] = useOther ? otherInput?.value || "" : input.value;
    } else {
      submission.meta[fieldId] = input.value;
    }
    if (["country", "tsp_name", "ptw_serial"].includes(fieldId) && PTW_TEMPLATE_CONFIG[submission.templateId]) {
      syncGeneratedPtwNumber(submission);
      const numberField = els.auditMeta.querySelector('[data-meta="ptw_number"]');
      if (numberField) numberField.value = submission.meta.ptw_number || "";
    }
    updateSubmissionTitle(submission);
    persistActiveSubmission(false);
    updateFinalSubtabBadge(submission);
    renderSidebar();
  }

  function syncGeneratedPtwNumber(submission) {
    const config = PTW_TEMPLATE_CONFIG[submission.templateId];
    if (!config) return;
    submission.meta ||= {};
    submission.meta.activity_type = config.activity;
    const countryPrefix = PTW_COUNTRY_PREFIXES[String(submission.meta.country || "").trim()];
    const partner = String(submission.meta.tsp_name || "").trim().replace(/[\\/]+/g, "-").replace(/\s+/g, " ");
    const serial = String(submission.meta.ptw_serial || "").trim();
    if (!countryPrefix || !partner || !/^\d+$/.test(serial)) {
      submission.meta.ptw_number = "";
      return;
    }

    const identityPrefix = `${countryPrefix}/${config.activity}/${partner}/`;
    const formattedSerial = serial.padStart(3, "0");
    const existingNumber = String(submission.meta.ptw_number || "");
    if (existingNumber.startsWith(identityPrefix) && existingNumber.endsWith(`/${formattedSerial}`)) return;

    const now = new Date();
    submission.meta.ptw_number = `${identityPrefix}${PTW_MONTH_NAMES[now.getMonth()]}/${now.getFullYear()}/${formattedSerial}`;
  }

  function validatePtwRequiredFields(submission, focusMissing = true) {
    if (!PTW_TEMPLATE_CONFIG[submission.templateId]) return true;
    ensureSubmissionShape(submission);
    const missing = submission.templateSnapshot.siteFields.filter((field) =>
      field.required && !String(submission.meta[field.id] || "").trim()
    );
    if (submission.meta.ptw_serial && !/^\d+$/.test(String(submission.meta.ptw_serial).trim())) {
      toast("PTW Serial Number must contain digits only.");
      if (focusMissing) els.auditMeta.querySelector('[data-meta="ptw_serial"]')?.focus();
      return false;
    }
    if (!PTW_COUNTRY_PREFIXES[String(submission.meta.country || "").trim()]) {
      toast("Select Uganda, Zambia, or Nigeria to generate the correct PTW Number prefix.");
      if (focusMissing) els.auditMeta.querySelector('[data-meta="country"]')?.focus();
      return false;
    }
    if (!missing.length) return true;
    toast(`Complete required PTW fields: ${missing.map((field) => field.label).join(", ")}. Enter the serial number to generate the PTW Number.`);
    if (focusMissing) els.auditMeta.querySelector(`[data-meta="${missing[0].id}"]`)?.focus();
    return false;
  }

  function validateSubmissionForExport(submission) {
    if (!validatePtwRequiredFields(submission)) return false;
    if (!submission.templateSnapshot.hoto) return true;
    ensureSubmissionShape(submission);
    const missing = submission.templateSnapshot.siteFields.filter((field) =>
      field.required && !String(submission.meta[field.id] || "").trim()
    );
    if (!missing.length) return true;
    toast(`Complete required HOTO details: ${missing.map((field) => field.label).join(", ")}.`);
    els.auditMeta.querySelector(`[data-meta="${missing[0].id}"]`)?.focus();
    return false;
  }

  const GENERAL_META_ALIASES = {
    site_id: ["site_id", "opco_site_id", "airtel_site_id"],
    site_name: ["site_name", "work_location", "site_name_address", "location_of_work"],
    country: ["country", "country_circle", "country_circle_name"],
    tower_height: ["tower_height", "country_tower_height", "country-tower-height"],
    site_type: ["site_type", "tower_type"],
    build_partner: ["build_partner", "tsp_name", "partner_name", "vendor_name"],
    quality_agency: ["quality_agency", "quality_audit_agency"],
    site_supervisor_name: ["site_supervisor_name", "supervisor", "partner_supervisor"],
    site_supervisor_contact: ["site_supervisor_contact", "site_supervisor_contact_number"]
  };
  const NON_REUSABLE_META_TERMS = /audit|inspection|permit|\bptw\b|engineer|\bauditor\b|signature|\bstatus\b|remarks?|comments?|verdict|punch.?list|summary|certification|date|time|serial|photo|evidence/i;

  function isIndusIdField(field) {
    if (!field) return false;
    const identity = `${field.id || ""} ${field.label || ""}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    return /\bindus\s+(?:site\s+)?id\b/.test(identity);
  }

  function getSubmissionIndusId(submission) {
    const field = submission.templateSnapshot.siteFields.find(isIndusIdField);
    return getMetaValue(submission.meta, ["indus_id", "indus-id", "indus_site_id", "indus-site-id", field?.id].filter(Boolean));
  }

  function getReusableFieldKey(field) {
    const id = String(field.id || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const label = String(field.label || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (/\bindus\s+(?:site\s+)?id\b/.test(`${id.replace(/_/g, " ")} ${label}`)) return "";
    if (/site\s*id\s*\/\s*name|site\s+id\s+name/.test(label) || id === "site_id_name") return "site_id";
    for (const [key, aliases] of Object.entries(GENERAL_META_ALIASES)) {
      const terms = [key, ...aliases].map((value) => value.toLowerCase().replace(/_/g, " "));
      if (terms.includes(id.replace(/_/g, " ")) || terms.includes(label)) return key;
    }
    return id || label;
  }

  function isReusableGeneralField(field) {
    if (isIndusIdField(field) || field.type === "personnel") return false;
    const identity = `${field.id || ""} ${field.label || ""}`;
    return !NON_REUSABLE_META_TERMS.test(identity);
  }

  function getReusableFieldValue(candidate, targetField) {
    const targetKey = getReusableFieldKey(targetField);
    const legacyCombinedField = (candidate.templateSnapshot.siteFields || []).find((field) =>
      field.id === "site_id_name" || /site\s*id\s*\/\s*name|site\s+id\s+name/i.test(field.label || "")
    );
    if (legacyCombinedField && ["site_id", "site_name"].includes(targetKey)) {
      const combined = String(candidate.meta?.[legacyCombinedField.id] || "");
      const parts = combined.split(/\s+\/\s+|\r?\n|\s+\|\s+/).map((part) => part.trim()).filter(Boolean);
      if (parts.length > 1) return targetKey === "site_id" ? parts[0] : parts.slice(1).join(" / ");
    }
    const aliases = [
      ...(targetField.autoFillFromPrevious || []),
      targetField.id,
      ...(GENERAL_META_ALIASES[getReusableFieldKey(targetField)] || [])
    ].filter(Boolean);
    const directValue = getMetaValue(candidate.meta, aliases);
    if (directValue) return directValue;

    for (const sourceField of candidate.templateSnapshot.siteFields || []) {
      if (getReusableFieldKey(sourceField) !== targetKey) continue;
      const value = candidate.meta?.[sourceField.id];
      if (value != null && typeof value !== "object" && String(value).trim()) return String(value).trim();
    }
    return "";
  }

  function canPrefillField(field, value) {
    if (!value || field.type !== "select") return Boolean(value);
    return field.options.includes(value) || field.allowOther;
  }

  function prefillSiteMetadataFromSavedReports(submission, indusId) {
    const normalizedId = String(indusId || "").trim().toLowerCase();
    const fields = submission.templateSnapshot.siteFields.filter(isReusableGeneralField);
    if (!normalizedId) return { matched: false, hasValues: false, filledFieldIds: [], filledCount: 0, matchCount: 0 };

    const previous = state.submissions
      .filter((candidate) => {
        if (candidate.id === submission.id) return false;
        const candidateId = getSubmissionIndusId(candidate);
        return candidateId.trim().toLowerCase() === normalizedId;
      })
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));

    const filledFieldIds = [];
    fields.forEach((field) => {
      if (String(submission.meta[field.id] || "").trim()) return;
      const value = previous.map((candidate) => getReusableFieldValue(candidate, field)).find(Boolean) || "";
      if (!canPrefillField(field, value)) return;
      submission.meta[field.id] = value;
      filledFieldIds.push(field.id);
    });

    return {
      matched: previous.length > 0,
      hasValues: filledFieldIds.length > 0,
      filledFieldIds,
      filledCount: filledFieldIds.length,
      matchCount: previous.length,
      values: Object.fromEntries(filledFieldIds.map((fieldId) => [fieldId, submission.meta[fieldId]]))
    };
  }

  function applyMetadataPrefillToForm(result, template) {
    (result.filledFieldIds || []).forEach((fieldId) => {
      const field = template.siteFields.find((item) => item.id === fieldId);
      const input = Array.from(els.auditMeta.querySelectorAll("[data-meta]")).find((item) => item.dataset.meta === fieldId);
      const container = input?.closest(".field-control");
      if (!field || !input || !container) return;
      if (input.tagName === "SELECT") {
        const otherInput = Array.from(container.querySelectorAll("[data-meta-other]")).find((item) => item.dataset.metaOther === fieldId);
        if (field.options.includes(result.values?.[fieldId])) input.value = result.values[fieldId];
        else if (field.allowOther && otherInput) {
          input.value = "__other__";
          otherInput.value = result.values[fieldId] || "";
          otherInput.classList.remove("hidden");
        }
      } else {
        input.value = result.values?.[fieldId] || "";
      }
      container.classList.add("field-control-prefilled");
    });
  }

  function getMetaValue(meta, ids) {
    for (const id of ids) {
      const value = meta?.[id];
      if (value != null && String(value).trim()) return String(value).trim();
    }
    return "";
  }

  function metadataPrefillMessage(result) {
    if (!result) return "";
    if (result.hasValues) return `Loaded ${result.filledCount} saved site detail${result.filledCount === 1 ? "" : "s"} from previous checksheet${result.matchCount === 1 ? "" : "s"}. Please verify the highlighted fields and update anything that changed.`;
    return result.matched
      ? "Previous checksheets found for this Indus ID. Existing entries were kept; verify them and update any details that changed."
      : "No saved details found for this Indus ID.";
  }

  function getReportFilenameBase(submission) {
    const meta = submission.meta || {};
    const indusId = getSubmissionIndusId(submission) || "UnknownIndusID";
    const siteField = submission.templateSnapshot.siteFields.find((field) => getReusableFieldKey(field) === "site_name");
    const siteName = getMetaValue(meta, ["site_name", "work_location", "site_name_address", siteField?.id].filter(Boolean)) || "UnknownSite";
    const checklistName = getReportChecklistLabel(submission.templateSnapshot.name || "Checksheet");
    return [indusId, siteName, checklistName]
      .map((part) => String(part || "").normalize("NFKC")
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
        .replace(/\s+/g, " ")
        .replace(/^[. ]+|[. ]+$/g, "")
        .slice(0, 90) || "Unknown")
      .join("_");
  }

  function getReportDisplayTitle(submission) {
    const meta = submission.meta || {};
    const siteField = submission.templateSnapshot.siteFields.find((field) => getReusableFieldKey(field) === "site_name");
    const siteName = getMetaValue(meta, ["site_name", "work_location", "site_name_address", siteField?.id].filter(Boolean));
    return getSubmissionIndusId(submission) && siteName
      ? getReportFilenameBase(submission)
      : submission.title || submission.templateSnapshot.name || "Untitled audit";
  }

  function getReportChecklistLabel(name) {
    return String(name)
      .replace(/^Civil Installation \(C-2\) Stage Audit Check Sheet$/i, "Civil installation (C2)")
      .replace(/^Civil Installation \(C-3\) Stage Audit Check Sheet$/i, "Civil installation (C3)");
  }

  async function printSubmissionPdf(submission) {
    const isMobileOrWebView = Boolean(window.AndroidBridge) || /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isMobileOrWebView) {
      try {
        toast("Generating PDF report...");
        const photoMap = await collectSubmissionPhotoMap(submission);
        await fetch(`/api/checksheets/${encodeURIComponent(submission.id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ submission, photoMap })
        });
        const response = await fetch(`/api/checksheets/${encodeURIComponent(submission.id)}/pdf`, {
          method: "POST"
        });
        if (response.ok) {
          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `${getReportFilenameBase(submission)}.pdf`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
          toast("PDF report downloaded.");
          return;
        }
      } catch {
        // fallback to print dialog below
      }
    }
    const originalTitle = document.title;
    await renderPrintReport(submission);
    document.title = getReportFilenameBase(submission);
    let restoreTimeout;
    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener("afterprint", restoreTitle);
      clearTimeout(restoreTimeout);
    };
    window.addEventListener("afterprint", restoreTitle, { once: true });
    restoreTimeout = setTimeout(restoreTitle, 60000);
    setTimeout(() => window.print(), 100);
  }

  function renderSummary(submission) {
    if (submission.templateSnapshot.photoComplianceDenominator) {
      const stats = getStats(submission);
      return [
        ["Days Documented", `${stats.daysDocumented}/${stats.total}`],
        ["Photos Submitted", stats.photos],
        ["Curing Compliance", `${stats.compliancePercent.toFixed(1)}%`]
      ]
        .map(([label, value]) => `
          <div class="summary-item">
            <strong>${value}</strong>
            <span>${label}</span>
          </div>
        `)
        .join("");
    }
    if (submission.templateId === REBOUND_HAMMER_TEMPLATE_ID) {
      const stats = getStats(submission);
      return [
        ["Test Areas", stats.total],
        ["Complete", stats.ok],
        ["Awaiting Readings", stats.pending],
        ["Photos", stats.photos]
      ]
        .map(([label, value]) => `
          <div class="summary-item">
            <strong>${value}</strong>
            <span>${label}</span>
          </div>
        `)
        .join("");
    }
    if (submission.templateSnapshot.hoto) {
      const stats = getStats(submission);
      return [
        ["Total Checkpoints", stats.total],
        ["Pass", stats.pass],
        ["Defect", stats.defect],
        ["Fail", stats.fail],
        ["N/A", stats.na],
        ["Pending", stats.pending],
        ["Photos", stats.photos]
      ].map(([label, value]) => `
        <div class="summary-item">
          <strong>${value}</strong>
          <span>${label}</span>
        </div>
      `).join("");
    }
    if (PTW_TEMPLATE_CONFIG[submission.templateId]) {
      const stats = getStats(submission);
      return [
        ["Total", stats.total],
        ["Yes", stats.yes],
        ["No", stats.no],
        ["N/A", stats.na],
        ["Pending", stats.pending],
        ["Photos", stats.photos]
      ].map(([label, value]) => `
        <div class="summary-item">
          <strong>${value}</strong>
          <span>${label}</span>
        </div>
      `).join("");
    }
    const stats = getStats(submission);
    const summary = [
      ["Total", stats.total],
      ["OK", stats.ok],
      ["Not OK", stats.notOk],
      ["Pending", stats.pending],
      ["Photos", stats.photos]
    ];
    if (stats.partial) summary.splice(3, 0, ["Partial OK", stats.partial]);
    return summary
      .map(
        ([label, value]) => `
          <div class="summary-item">
            <strong>${value}</strong>
            <span>${label}</span>
          </div>
        `
      )
      .join("");
  }

  function renderAuditSummary(submission) {
    const showSummary = !PTW_TEMPLATE_CONFIG[submission.templateId];
    els.auditSummary.style.display = showSummary ? "" : "none";
    els.auditSummary.innerHTML = showSummary ? renderSummary(submission) : "";
  }

  function renderSection(section, submission) {
    if (section.informational) {
      return `
        <section class="section-block">
          <div class="section-title">
            <div>
              <h3>${escapeHtml(section.title)}</h3>
              ${section.description ? `<p>${escapeHtml(section.description)}</p>` : ""}
            </div>
          </div>
          ${section.prefixLines.length ? `
            <div class="section-prefix-lines">
              ${section.prefixLines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
            </div>
          ` : ""}
        </section>
      `;
    }
    const checkpointCount = section.items.filter((item) => !item.commentOnly).length;
    return `
      <section class="section-block">
        <div class="section-title">
          <div>
            <h3>${escapeHtml(section.title)}</h3>
            ${section.description ? `<p>${escapeHtml(section.description)}</p>` : ""}
          </div>
          ${checkpointCount ? `<span class="tag">${checkpointCount} checkpoints</span>` : ""}
        </div>
        <div class="checkpoint-list">
          ${section.items.map((item) => renderCheckpoint(section, item, submission)).join("")}
        </div>
      </section>
    `;
  }

  function renderCheckpoint(section, item, submission) {
    const response = getItemResponse(submission, item.id);
    const fieldLabel = item.inputLabel || "Remarks";
    const statusOptions = item.statusOptions?.length ? item.statusOptions : STATUS_OPTIONS;
    const readingCount = Number(item.readingCount) || 0;
    return `
      <article class="checkpoint ${readingCount ? "checkpoint-reading" : ""}" data-section-id="${escapeAttr(section.id)}" data-item-id="${escapeAttr(
        item.id
      )}">
        <div class="checkpoint-main">
          ${item.commentOnly ? "" : `
            <div class="checkpoint-kicker">
              <span class="checkpoint-id">${escapeHtml(getCheckpointSerial(submission.templateSnapshot, item))}</span>
              ${readingCount || item.hideStatus ? "" : statusPill(response.status)}
            </div>
            <h4>${escapeHtml(item.item)}</h4>
          `}
          ${item.descriptionLabel ? `
            <label class="checkpoint-description-control">
              <span>${escapeHtml(item.descriptionLabel)}</span>
              <textarea data-response-field="description" placeholder="Write ${escapeAttr(item.descriptionLabel.toLowerCase())}">${escapeHtml(response.description || "")}</textarea>
            </label>
          ` : ""}
          ${item.criteria ? `<p class="checkpoint-criteria">${escapeHtml(item.criteria)}</p>` : ""}
        </div>
        ${readingCount ? renderReadingControls(item, response) : `
          <div class="checkpoint-control">
            ${item.commentOnly || item.hideStatus ? "" : `
              <label>Status</label>
              <select data-response-field="status">
                ${statusOptions.map(
                  (option) =>
                    `<option value="${escapeAttr(option)}" ${response.status === option ? "selected" : ""}>${escapeHtml(option)}</option>`
                ).join("")}
              </select>
            `}
            ${renderAnswerControl(item, response)}
            <label>${escapeHtml(fieldLabel)}</label>
            <textarea data-response-field="remarks" placeholder="${escapeAttr(fieldLabel)}">${escapeHtml(
              response.remarks || ""
            )}</textarea>
            <div class="remark-ai-bar">
              <button class="mini-ai-btn" type="button" data-voice-remark title="Dictate remark with microphone">
                <i data-lucide="mic"></i> Voice Note
              </button>
              <button class="mini-ai-btn" type="button" data-polish-remark title="Polish field note into QA engineering remark">
                <i data-lucide="sparkles"></i> AI Polish
              </button>
            </div>
            ${item.photoRequired ? renderPhotoUploader("item", item.id, response.photos || [], item.photoLimit || PHOTO_LIMIT) : ""}
          </div>
        `}
      </article>
    `;
  }

  function renderAnswerControl(item, response) {
    if (!item.answerType) return "";
    const label = item.answerLabel || "Recorded value";
    if (item.answerType === "select") {
      return `
        <label>${escapeHtml(label)}</label>
        <select data-response-field="value">
          <option value="">Select...</option>
          ${(item.answerOptions || []).map((option) =>
            `<option value="${escapeAttr(option)}" ${response.value === option ? "selected" : ""}>${escapeHtml(option)}</option>`
          ).join("")}
        </select>
      `;
    }
    if (item.answerType === "textarea") {
      return `
        <label>${escapeHtml(label)}</label>
        <textarea data-response-field="value" placeholder="${escapeAttr(item.answerPlaceholder || label)}">${escapeHtml(response.value || "")}</textarea>
      `;
    }
    return `
      <label>${escapeHtml(label)}</label>
      <input type="${item.answerType === "number" ? "number" : item.answerType === "date" ? "date" : "text"}" ${item.answerType === "number" ? 'step="any" inputmode="decimal"' : ""}
        data-response-field="value" placeholder="${escapeAttr(item.answerPlaceholder || label)}" value="${escapeAttr(response.value || "")}" />
    `;
  }

  function renderReadingControls(item, response) {
    const readings = getReadingValues(response, item.readingCount);
    const average = calculateAveragePoint(readings);
    return `
      <div class="reading-inputs">
        <div class="reading-entry-grid">
          ${readings.map((value, index) => `
            <label>
              Reading ${index + 1}
              <input type="number" step="any" inputmode="decimal" data-reading-index="${index}" value="${escapeAttr(value)}" />
            </label>
          `).join("")}
        </div>
        <div class="reading-summary-row">
          <label class="reading-summary-control reading-average">
            ${escapeHtml(item.averageLabel || "Average Point")}
            <output data-reading-average>${escapeHtml(formatAveragePoint(average)) || "-"}</output>
          </label>
          <label class="reading-summary-control">
            ${escapeHtml(item.curveValueLabel || "Curve Value")}
            <input type="number" step="any" inputmode="decimal" data-response-field="curveValue" value="${escapeAttr(response.curveValue || "")}" />
          </label>
        </div>
      </div>
    `;
  }

  function renderPhotoDocumentation(template, submission) {
    if (!template.photoRequirements?.length) return "";
    const photoLimit = template.photoLimit || PHOTO_LIMIT;
    const hasPointSpecificLimits = template.photoRequirements.some(
      (requirement) => requirement.limit && requirement.limit !== photoLimit
    );
    return `
      <section class="section-block">
        <div class="section-title">
          <div>
            <h3>Photographic Documentation</h3>
            <p>${hasPointSpecificLimits ? "Photo limits are shown on each point." : `Each photo point accepts up to ${photoLimit} photo${photoLimit === 1 ? "" : "s"}.`}</p>
          </div>
          <span class="tag">${template.photoRequirements.length} photo points</span>
        </div>
        <div class="photo-requirements ${TEMPLATE_PHOTO_LIMITS[template.id] === 1 ? "photo-requirements-two-up" : ""}">
          ${template.photoRequirements.map((requirement) => {
            const evidence = getPhotoEvidence(submission, requirement.id);
            return `
              <div class="photo-requirement" data-photo-id="${escapeAttr(requirement.id)}">
                <h4>${escapeHtml(requirement.title)}</h4>
                <p class="checkpoint-criteria">${escapeHtml(requirement.requirement)}</p>
                ${requirement.descriptionLabel ? `
                  <label class="photo-description-control">
                    <span>${escapeHtml(requirement.descriptionLabel)}</span>
                    <textarea data-photo-description="${escapeAttr(requirement.id)}" placeholder="Write ${escapeAttr(requirement.descriptionLabel.toLowerCase())}">${escapeHtml(evidence.description || "")}</textarea>
                  </label>
                ` : ""}
                ${renderPhotoUploader("requirement", requirement.id, evidence.photos || [], requirement.limit || photoLimit)}
              </div>
            `;
          }).join("")}
        </div>
      </section>
    `;
  }

  function renderPhotoUploader(scope, id, photos, limit = PHOTO_LIMIT) {
    const remaining = Math.max(0, limit - photos.length);
    return `
      <div class="photo-uploader" data-photo-scope="${escapeAttr(scope)}" data-photo-key="${escapeAttr(id)}">
        <label class="photo-label">Photos (${photos.length}/${limit})</label>
        <label class="photo-drop">
          <i data-lucide="camera"></i>
          ${remaining ? `Capture up to ${remaining} geo-tagged photo${remaining === 1 ? "" : "s"}` : "Photo limit reached"}
          <input type="file" data-photo-input hidden accept="image/*" capture="environment" ${limit > 1 ? "multiple" : ""} ${
            remaining ? "" : "disabled"
          } />
        </label>
        <p class="photo-note">GPS permission is required. Date, time, and latitude/longitude are stamped onto and saved with each photo.</p>
        <div class="photo-grid">
          ${photos
            .map(
              (photo, index) => `
                <div class="photo-tile">
                  <div class="photo-image-frame">
                    <img data-photo-ref="${escapeAttr(getPhotoStorageKey(photo))}" src="${escapeAttr(getPhotoRenderSrc(photo))}" alt="Captured evidence photo" />
                  </div>
                  <div class="photo-toolbar">
                    <button type="button" class="photo-ai-inspect-btn" data-ai-inspect-photo="${index}" title="AI Inspect Photo">AI Inspect</button>
                    <button type="button" data-remove-photo="${index}" title="Remove photo" aria-label="Remove photo">&times;</button>
                  </div>
                </div>
              `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function bindChecklistEvents(submission) {
    els.checklistSections.querySelectorAll("[data-response-field]").forEach((input) => {
      input.addEventListener(input.tagName === "SELECT" ? "change" : "input", () => {
        const checkpoint = input.closest("[data-item-id]");
        const response = getItemResponse(submission, checkpoint.dataset.itemId);
        response[input.dataset.responseField] = input.value;
        persistActiveSubmission(false);
        if (input.dataset.responseField === "status") renderAuditSummary(submission);
        renderSidebar();
      });
    });

    els.checklistSections.querySelectorAll("[data-reading-index]").forEach((input) => {
      input.addEventListener("input", () => {
        const checkpoint = input.closest("[data-item-id]");
        const response = getItemResponse(submission, checkpoint.dataset.itemId);
        const item = submission.templateSnapshot.sections
          .flatMap((section) => section.items)
          .find((candidate) => candidate.id === checkpoint.dataset.itemId);
        response.readings = getReadingValues(response, item.readingCount);
        response.readings[Number(input.dataset.readingIndex)] = input.value;
        const average = calculateAveragePoint(response.readings);
        const output = checkpoint.querySelector("[data-reading-average]");
        if (output) output.textContent = formatAveragePoint(average) || "-";
        persistActiveSubmission(false);
        renderAuditSummary(submission);
        renderSidebar();
      });
    });

    els.checklistSections.querySelectorAll("[data-photo-input]").forEach((input) => {
      input.addEventListener("change", async () => {
        const uploader = input.closest("[data-photo-scope]");
        await addPhotos(submission, uploader.dataset.photoScope, uploader.dataset.photoKey, input.files);
        persistActiveSubmission(false);
        renderFill();
      });
    });

    els.checklistSections.querySelectorAll("[data-remove-photo]").forEach((button) => {
      button.addEventListener("click", () => {
        const uploader = button.closest("[data-photo-scope]");
        const photos = getPhotos(submission, uploader.dataset.photoScope, uploader.dataset.photoKey);
        photos.splice(Number(button.dataset.removePhoto), 1);
        persistActiveSubmission(false);
        renderFill();
      });
    });

    els.checklistSections.querySelectorAll("[data-photo-description]").forEach((input) => {
      input.addEventListener("input", () => {
        const evidence = getPhotoEvidence(submission, input.dataset.photoDescription);
        evidence.description = input.value;
        persistActiveSubmission(false);
      });
    });

    els.checklistSections.querySelectorAll("[data-voice-remark]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!window.ChecksheetAutomation) return;
        const checkpoint = button.closest("[data-item-id]");
        const textarea = checkpoint?.querySelector('[data-response-field="remarks"]');
        if (!textarea) return;
        button.disabled = true;
        window.ChecksheetAutomation.startVoiceDictation(
          (transcript) => {
            textarea.value = textarea.value ? `${textarea.value.trim()} ${transcript}` : transcript;
            textarea.dispatchEvent(new Event("input", { bubbles: true }));
            toast("Voice note captured.");
            button.disabled = false;
          },
          (err) => {
            toast(err);
            button.disabled = false;
          }
        );
      });
    });

    els.checklistSections.querySelectorAll("[data-polish-remark]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (!window.ChecksheetAutomation) return;
        const checkpoint = button.closest("[data-item-id]");
        const itemId = checkpoint?.dataset.itemId;
        const textarea = checkpoint?.querySelector('[data-response-field="remarks"]');
        const item = submission.templateSnapshot.sections.flatMap((s) => s.items).find((c) => c.id === itemId);
        if (!textarea || !textarea.value.trim()) {
          toast("Enter a short field note first before polishing.");
          return;
        }
        button.disabled = true;
        try {
          const res = await window.ChecksheetAutomation.apiFetch("/api/ai/polish-remark", {
            method: "POST",
            body: JSON.stringify({
              text: textarea.value,
              checkpointTitle: item?.item || "",
              criteria: item?.criteria || ""
            })
          });
          textarea.value = res.remark;
          textarea.dispatchEvent(new Event("input", { bubbles: true }));
          toast("Remark polished by AI.");
        } catch (err) {
          alert(err.message);
        } finally {
          button.disabled = false;
        }
      });
    });

    els.checklistSections.querySelectorAll("[data-ai-inspect-photo]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (!window.ChecksheetAutomation) return;
        const uploader = button.closest("[data-photo-scope]");
        const photoIndex = Number(button.dataset.aiInspectPhoto);
        const photos = getPhotos(submission, uploader.dataset.photoScope, uploader.dataset.photoKey);
        const photo = photos[photoIndex];
        if (!photo) return;
        const checkpoint = button.closest("[data-item-id]");
        const reqBlock = button.closest("[data-photo-id]");
        let title = "Site Evidence Photo";
        let criteria = "";
        if (checkpoint) {
          const item = submission.templateSnapshot.sections.flatMap((s) => s.items).find((c) => c.id === checkpoint.dataset.itemId);
          title = item?.item || title;
          criteria = item?.criteria || "";
        } else if (reqBlock) {
          const req = (submission.templateSnapshot.photoRequirements || []).find((r) => r.id === reqBlock.dataset.photoId);
          title = req?.title || title;
          criteria = req?.requirement || "";
        }
        button.disabled = true;
        const prevText = button.textContent;
        button.textContent = "Inspecting...";
        try {
          const imageDataUrl = await resolvePhotoSrc(photo);
          const result = await window.ChecksheetAutomation.apiFetch("/api/ai/inspect-photo", {
            method: "POST",
            body: JSON.stringify({ imageDataUrl, checkpointTitle: title, criteria })
          });
          const summaryMsg = `AI Inspection (${result.model || "Gemini"}):\nVerdict: ${result.verdict} (${result.confidence} confidence)\nObservations: ${result.observations}\nSuggested Remark: ${result.suggestedRemark}`;
          if (checkpoint && confirm(`${summaryMsg}\n\nApply suggested remark to this checkpoint?`)) {
            const textarea = checkpoint.querySelector('[data-response-field="remarks"]');
            if (textarea) {
              textarea.value = result.suggestedRemark || result.observations;
              textarea.dispatchEvent(new Event("input", { bubbles: true }));
            }
          } else if (!checkpoint) {
            alert(summaryMsg);
          }
        } catch (err) {
          alert(err.message);
        } finally {
          button.disabled = false;
          button.textContent = prevText;
        }
      });
    });

  }

  function renderTemplates() {
    els.templateList.innerHTML = CHECKLIST_GROUPS.map((group) => {
      const templates = getTemplatesForGroup(group);
      const heading = [group.function, group.team, group.workstream].filter(Boolean).join(" / ");
      const contents = templates.length
        ? templates.map((template) => {
            const stats = getTemplateStats(template);
            return `
              <article class="template-item">
                <div>
                  <h3>${escapeHtml(template.name)}</h3>
                  <p class="muted">${escapeHtml(template.source || "Manual template")}</p>
                  <div class="tag-row">
                    <span class="tag">${stats.sections} sections</span>
                    <span class="tag">${stats.items} checkpoints</span>
                    <span class="tag">${stats.photos} photo points</span>
                    ${template.revision ? `<span class="tag">${escapeHtml(template.revision)}</span>` : ""}
                  </div>
                </div>
                <div class="row-actions">
                  <button class="ghost-button" type="button" data-template-action="edit" data-template-id="${escapeAttr(
                    template.id
                  )}">
                    <i data-lucide="pencil"></i>
                    Edit
                  </button>
                  <button class="secondary-button" type="button" data-template-action="copy" data-template-id="${escapeAttr(
                    template.id
                  )}">
                    <i data-lucide="copy"></i>
                    Copy
                  </button>
                  <button class="ghost-button" type="button" data-template-action="download" data-template-id="${escapeAttr(
                    template.id
                  )}">
                    <i data-lucide="download"></i>
                    JSON
                  </button>
                  ${
                    template.id === defaultTemplate.id
                      ? ""
                      : `<button class="danger-button" type="button" data-template-action="delete" data-template-id="${escapeAttr(
                          template.id
                        )}"><i data-lucide="trash-2"></i>Delete</button>`
                  }
                </div>
              </article>
            `;
          })
        .join("")
        : `<p class="empty-state template-group-empty">${group.function === "O&M" ? "No O&amp;M checklists are assigned yet." : "No checklists assigned yet."}</p>`;
      return `<section class="template-group"><h3>${escapeHtml(heading)}</h3><div class="template-group-items">${contents}</div></section>`;
    }).join("");

    els.templateList.querySelectorAll("[data-template-action]").forEach((button) => {
      button.addEventListener("click", () => handleTemplateAction(button.dataset.templateAction, button.dataset.templateId));
    });

    refreshIcons();
  }

  function handleTemplateAction(action, templateId) {
    const template = state.templates.find((item) => item.id === templateId);
    if (!template) return;

    if (action === "edit") openTemplateEditor(templateId);
    if (action === "copy") {
      const copy = normalizeTemplate({
        ...deepClone(template),
        id: uid("tpl"),
        name: `${template.name} Copy`,
        source: "Duplicated in app"
      });
      state.templates.push(copy);
      saveState();
      renderTemplates();
    }
    if (action === "download") downloadJson(template, `${slugify(template.name)}.json`);
    if (action === "delete") {
      const used = state.submissions.some((submission) => submission.templateId === templateId);
      const message = used
        ? "This template has saved audits. Delete the template anyway? Existing saved audits keep their snapshot."
        : "Delete this template?";
      if (!confirm(message)) return;
      state.templates = state.templates.filter((item) => item.id !== templateId);
      saveState();
      renderTemplates();
    }
  }

  function openTemplateEditor(templateId) {
    const template = state.templates.find((item) => item.id === templateId);
    if (!template) return;
    editingTemplateId = templateId;
    els.templateJson.value = JSON.stringify(template, null, 2);
    els.templateEditor.classList.remove("hidden");
    els.templateJson.focus();
  }

  function renderReports() {
    const query = (els.reportSearch.value || "").trim().toLowerCase();
    const reports = [...state.submissions]
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .filter((submission) => {
        const haystack = [
          submission.title,
          submission.templateSnapshot?.name,
          ...Object.values(submission.meta || {})
        ]
          .join(" ")
          .toLowerCase();
        return !query || haystack.includes(query);
      });

    if (!reports.length) {
      els.reportsList.innerHTML = `<div class="empty-state">No saved reports found.</div>`;
      return;
    }

    els.reportsList.innerHTML = reports
      .map((submission) => {
        const stats = getStats(submission);
        return `
          <article class="report-item">
            <div>
              <h3>${escapeHtml(getReportDisplayTitle(submission))}</h3>
              <p class="muted">${escapeHtml(submission.templateSnapshot?.name || "Template")} · Updated ${formatDateTime(
                submission.updatedAt
              )}</p>
              <div class="tag-row">
                ${submission.templateSnapshot?.photoComplianceDenominator
                  ? `<span class="tag">${stats.daysDocumented}/${stats.total} days</span><span class="tag">${stats.compliancePercent.toFixed(1)}% compliance</span>`
                  : submission.templateId === REBOUND_HAMMER_TEMPLATE_ID
                    ? `<span class="tag">${stats.ok}/${stats.total} areas complete</span><span class="tag">${stats.pending} Awaiting Readings</span>`
                    : PTW_TEMPLATE_CONFIG[submission.templateId]
                      ? `<span class="tag">${stats.yes} Yes</span><span class="tag">${stats.no} No</span><span class="tag">${stats.pending} Pending</span>`
                    : `<span class="tag">${stats.ok}/${stats.total} OK</span><span class="tag">${stats.notOk} Not OK</span><span class="tag">${stats.pending} Pending</span>`}
                <span class="tag">${stats.photos} Photos</span>
                ${submission.finalSubmission ? `<span class="tag" style="background:#dcfce7;color:#166534;">Submitted (${escapeHtml(submission.finalSubmission.receiptId)})</span>` : ""}
              </div>
            </div>
            <div class="row-actions">
              <button class="secondary-button" type="button" data-report-action="edit" data-report-id="${escapeAttr(
                submission.id
              )}"><i data-lucide="pencil"></i>Edit</button>
              <button class="ghost-button" type="button" data-report-action="pdf" data-report-id="${escapeAttr(
                submission.id
              )}"><i data-lucide="file-down"></i>PDF</button>
              <button class="ghost-button" type="button" data-report-action="copy" data-report-id="${escapeAttr(
                submission.id
              )}"><i data-lucide="copy"></i>Copy</button>
              <button class="danger-button" type="button" data-report-action="delete" data-report-id="${escapeAttr(
                submission.id
              )}"><i data-lucide="trash-2"></i>Delete</button>
            </div>
          </article>
        `;
      })
      .join("");

    els.reportsList.querySelectorAll("[data-report-action]").forEach((button) => {
      button.addEventListener("click", () => handleReportAction(button.dataset.reportAction, button.dataset.reportId));
    });
    renderServerSubmissionArchive();
    refreshIcons();
  }

  async function handleReportAction(action, reportId) {
    const submission = state.submissions.find((item) => item.id === reportId);
    if (!submission) return;

    if (action === "edit") {
      state.activeSubmissionId = reportId;
      saveState();
      activeTab = "fill";
      render();
    }
    if (action === "pdf") {
      if (!validatePtwRequiredFields(submission, false)) {
        state.activeSubmissionId = reportId;
        saveState();
        activeTab = "fill";
        render();
        return;
      }
      await printSubmissionPdf(submission);
    }
    if (action === "copy") {
      const copy = deepClone(submission);
      copy.id = uid("audit");
      copy.title = `${submission.title || "Audit"} Copy`;
      copy.createdAt = new Date().toISOString();
      copy.updatedAt = copy.createdAt;
      if (PTW_TEMPLATE_CONFIG[copy.templateId]) {
        copy.meta ||= {};
        copy.meta.ptw_serial = "";
        copy.meta.ptw_number = "";
        syncGeneratedPtwNumber(copy);
      }
      state.submissions.push(copy);
      state.activeSubmissionId = copy.id;
      saveState();
      activeTab = "fill";
      render();
    }
    if (action === "delete") {
      if (!confirm("Delete this saved report?")) return;
      state.submissions = state.submissions.filter((item) => item.id !== reportId);
      if (state.activeSubmissionId === reportId) state.activeSubmissionId = state.submissions[0]?.id || null;
      saveState();
      renderReports();
      renderSidebar();
    }
  }

  function createSubmission(templateId) {
    const template = state.templates.find((item) => item.id === templateId) || state.templates[0] || defaultTemplate;
    const now = new Date().toISOString();
    const submission = {
      id: uid("audit"),
      templateId: template.id,
      templateSnapshot: deepClone(template),
      title: `New ${template.name}`,
      createdAt: now,
      updatedAt: now,
      meta: {},
      itemResponses: {},
      photoEvidence: {}
    };
    ensureSubmissionShape(submission);
    state.submissions.push(submission);
    state.activeSubmissionId = submission.id;
    saveState();
    return submission;
  }

  function ensureSubmissionShape(submission) {
    const currentTemplate = state.templates.find((item) => item.id === submission.templateId);
    const currentPtwTemplate = PTW_TEMPLATE_CONFIG[submission.templateId] ? currentTemplate : null;
    const savedTemplate = submission.templateSnapshot;
    const migratePtwTemplate = Boolean(
      currentPtwTemplate && (Number(savedTemplate?.schemaVersion) || 0) < (Number(currentPtwTemplate.schemaVersion) || 0)
    );
    const migrateHotoTemplate = Boolean(
      submission.templateId === AIRTEL_HOTO_TEMPLATE_ID && currentTemplate &&
      (Number(savedTemplate?.schemaVersion) || 0) < (Number(currentTemplate.schemaVersion) || 0)
    );
    const template = migratePtwTemplate
      ? currentPtwTemplate
      : savedTemplate || state.templates.find((item) => item.id === submission.templateId) || defaultTemplate;
    submission.templateSnapshot = normalizeTemplate(template);
    if (migrateHotoTemplate) {
      const identitySection = submission.templateSnapshot.sections.find((section) => section.id === "hoto-site-identity");
      if (identitySection) identitySection.items = identitySection.items.filter((item) => !["2", "3", "3a"].includes(item.id));
      submission.templateSnapshot.schemaVersion = currentTemplate.schemaVersion;
    }
    assignHotoDisplayNumbers(submission.templateSnapshot);
    submission.meta ||= {};
    migrateStandardMeta(submission.meta);
    if (migratePtwTemplate) {
      submission.ptwTemplateMigrated = true;
      copyMetaIfEmpty(submission.meta, "site_name", ["site_name_id"]);
      copyMetaIfEmpty(submission.meta, "esh_representative_name", ["manager_name"]);
      const priorSerial = String(submission.meta.ptw_number || "").match(/\/(\d+)$/)?.[1];
      if (!submission.meta.ptw_serial && priorSerial) submission.meta.ptw_serial = priorSerial;
    }
    submission.itemResponses ||= {};
    submission.photoEvidence ||= {};

    submission.templateSnapshot.siteFields.forEach((field) => {
      if (field.type === "date" && !submission.meta[field.id]) {
        submission.meta[field.id] = submission.ptwTemplateMigrated
          ? ""
          : new Date().toISOString().slice(0, 10);
      } else if (field.type === "personnel") {
        submission.meta[field.id] = normalizePersonnelRows(submission.meta[field.id]);
      } else if (submission.meta[field.id] == null) {
        submission.meta[field.id] = "";
      }
    });
    syncGeneratedPtwNumber(submission);

    submission.templateSnapshot.sections.forEach((section) => {
      section.items.forEach((item) => {
        if (!submission.itemResponses[item.id]) {
          submission.itemResponses[item.id] = {
            status: "Pending",
            remarks: "",
            photos: [],
            value: ""
          };
        }
        submission.itemResponses[item.id].value ??= "";
        if (item.readingCount) {
          const response = submission.itemResponses[item.id];
          response.readings = Array.from({ length: item.readingCount }, (_, index) => response.readings?.[index] ?? "");
        }
      });
    });

    submission.templateSnapshot.photoRequirements.forEach((requirement) => {
      if (!submission.photoEvidence[requirement.id]) {
        submission.photoEvidence[requirement.id] = { photos: [] };
      }
    });
    if (submission.templateId === "tpl-rfai-document-checklist") updateSubmissionTitle(submission);
    if (migrateHotoTemplate) saveState();
  }

  function getActiveSubmission() {
    return state.submissions.find((submission) => submission.id === state.activeSubmissionId) || null;
  }

  function migrateStandardMeta(meta) {
    copyMetaIfEmpty(meta, "indus_id", ["indus_id", "indus-id", "indus_site_id", "indus-site-id"]);
    copyMetaIfEmpty(meta, "site_id", ["site_id_name", "site_id", "opco_site_id"]);
    copyMetaIfEmpty(meta, "site_name", ["site_name", "site_name_address"]);
    copyMetaIfEmpty(meta, "country", ["country_circle", "country_circle_name", "country"]);
    copyMetaIfEmpty(meta, "tower_height", ["tower_height", "country-tower-height", "country_tower_height"]);
    copyMetaIfEmpty(meta, "quality_agency", ["quality_audit_agency", "quality_agency"]);
    copyMetaIfEmpty(meta, "audit_date", ["date_of_audit", "date_of_inspection", "audit_date"]);
    copyMetaIfEmpty(meta, "audit_start_time", ["audit_start_time"]);
    copyMetaIfEmpty(meta, "audit_end_time", ["audit_end_time"]);
  }

  function copyMetaIfEmpty(meta, target, sources) {
    if (meta[target]) return;
    const source = sources.find((key) => meta[key]);
    if (source) meta[target] = meta[source];
  }

  function getItemResponse(submission, itemId) {
    submission.itemResponses[itemId] ||= { status: "Pending", remarks: "", photos: [], value: "" };
    submission.itemResponses[itemId].value ??= "";
    return submission.itemResponses[itemId];
  }

  function getCheckpointSerial(template, item) {
    return template.hoto ? item.displayNumber || item.id : item.id;
  }

  function getPhotoEvidence(submission, requirementId) {
    submission.photoEvidence[requirementId] ||= { photos: [] };
    return submission.photoEvidence[requirementId];
  }

  function getPhotos(submission, scope, key) {
    if (scope === "item") return getItemResponse(submission, key).photos;
    return getPhotoEvidence(submission, key).photos;
  }

  async function addPhotos(submission, scope, key, files) {
    const photos = getPhotos(submission, scope, key);
    const itemPhotoLimit = scope === "item"
      ? submission.templateSnapshot.sections.flatMap((section) => section.items).find((item) => item.id === key)?.photoLimit
      : 0;
    const pointLimit = scope === "requirement"
      ? submission.templateSnapshot.photoRequirements.find((requirement) => requirement.id === key)?.limit || PHOTO_LIMIT
      : itemPhotoLimit || PHOTO_LIMIT;
    const available = pointLimit - photos.length;
    if (available <= 0) return;
    const selected = Array.from(files).slice(0, available);
    let location;
    try {
      location = await getGeoTag();
    } catch (error) {
      alert(error.message);
      return;
    }
    for (const file of selected) {
      try {
        photos.push(await fileToPhoto(file, location));
      } catch (error) {
        alert(error.message || "Could not store this photo.");
      }
    }
    if (files.length > available) {
      alert(`Only ${pointLimit} photo${pointLimit === 1 ? "" : "s"} allowed for this point.`);
    }
  }

  function fileToPhoto(file, location) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith("image/")) {
        reject(new Error("Only image files can be uploaded."));
        return;
      }
      const capturedAt = new Date().toISOString();
      const reader = new FileReader();
      reader.onload = () => {
        const originalSrc = reader.result;
        const image = new Image();
        image.onload = () => {
          const maxEdge = 1280;
          const naturalWidth = image.naturalWidth || image.width;
          const naturalHeight = image.naturalHeight || image.height;
          const scale = Math.min(1, maxEdge / Math.max(naturalWidth, naturalHeight));
          const width = Math.max(1, Math.round(naturalWidth * scale));
          const height = Math.max(1, Math.round(naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0, width, height);
          drawPhotoStamp(context, width, height, capturedAt, location);
          storePhotoRecord(canvas.toDataURL("image/jpeg", 0.72), location, capturedAt).then(resolve).catch(reject);
        };
        image.onerror = () => {
          storePhotoRecord(originalSrc, location, capturedAt).then(resolve).catch(reject);
        };
        image.src = originalSrc;
      };
      reader.onerror = () => reject(new Error("Could not read the file."));
      reader.readAsDataURL(file);
    });
  }

  async function storePhotoRecord(src, location, capturedAt) {
    const storageKey = uid("photo");
    photoSrcCache.set(storageKey, src);
    const record = buildPhotoRecord(storageKey, location, capturedAt);
    try {
      await putPhotoSrc(storageKey, src);
      return record;
    } catch (error) {
      return { ...record, src, storage: "inline" };
    }
  }

  function buildPhotoRecord(storageKey, location, capturedAt) {
    return {
      id: storageKey,
      storage: "indexedDB",
      storageKey,
      capturedAt,
      location
    };
  }

  function getPhotoStorageKey(photo) {
    return photo?.storageKey || photo?.id || "";
  }

  function getPhotoRenderSrc(photo) {
    const storageKey = getPhotoStorageKey(photo);
    return photo?.src || (storageKey ? photoSrcCache.get(storageKey) : "") || PHOTO_PLACEHOLDER;
  }

  async function resolvePhotoSrc(photo) {
    if (!photo) return PHOTO_PLACEHOLDER;
    if (photo.src) return photo.src;
    const storageKey = getPhotoStorageKey(photo);
    if (!storageKey) return PHOTO_PLACEHOLDER;
    if (photoSrcCache.has(storageKey)) return photoSrcCache.get(storageKey);
    const stored = await getPhotoSrc(storageKey).catch(() => "");
    if (!stored) return PHOTO_PLACEHOLDER;
    photoSrcCache.set(storageKey, stored);
    return stored;
  }

  async function hydratePhotoImages(root) {
    const images = Array.from(root.querySelectorAll("[data-photo-ref]"));
    images.forEach((image) => {
      image.addEventListener("load", () => updatePhotoFrameOrientation(image));
      updatePhotoFrameOrientation(image);
    });
    await Promise.all(
      images.map(async (image) => {
        const storageKey = image.dataset.photoRef;
        if (!storageKey) return;
        const stored = photoSrcCache.get(storageKey) || (await getPhotoSrc(storageKey).catch(() => ""));
        if (stored) {
          photoSrcCache.set(storageKey, stored);
          image.src = stored;
          updatePhotoFrameOrientation(image);
        }
      })
    );
  }

  function updatePhotoFrameOrientation(image) {
    const frame = image.closest(".photo-image-frame");
    if (!frame || !image.naturalWidth || !image.naturalHeight) return;
    frame.classList.remove("photo-portrait", "photo-landscape", "photo-square");
    if (image.naturalWidth === image.naturalHeight) {
      frame.classList.add("photo-square");
    } else {
      frame.classList.add(image.naturalHeight > image.naturalWidth ? "photo-portrait" : "photo-landscape");
    }
  }

  function openPhotoDb() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("Offline photo storage is not supported."));
    if (photoDbPromise) return photoDbPromise;
    photoDbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(PHOTO_DB_NAME, PHOTO_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PHOTO_STORE_NAME)) db.createObjectStore(PHOTO_STORE_NAME, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open offline photo storage."));
      request.onblocked = () => reject(new Error("Offline photo storage is blocked by another app tab."));
    });
    return photoDbPromise;
  }

  async function putPhotoSrc(id, src) {
    const db = await openPhotoDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(PHOTO_STORE_NAME, "readwrite");
      transaction.objectStore(PHOTO_STORE_NAME).put({ id, src, updatedAt: new Date().toISOString() });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("Could not store this photo offline."));
    });
  }

  async function getPhotoSrc(id) {
    if (!id) return "";
    const db = await openPhotoDb();
    return new Promise((resolve, reject) => {
      const request = db.transaction(PHOTO_STORE_NAME, "readonly").objectStore(PHOTO_STORE_NAME).get(id);
      request.onsuccess = () => resolve(request.result?.src || "");
      request.onerror = () => reject(request.error || new Error("Could not load this stored photo."));
    });
  }

  function getGeoTag() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("GPS location is required for photo capture, but this browser does not support location."));
        return;
      }
      const onSuccess = (position) => {
        resolve({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
          accuracy: Math.round(position.coords.accuracy || 0)
        });
      };
      navigator.geolocation.getCurrentPosition(
        onSuccess,
        (err) => {
          if (err && err.code === 1) {
            reject(new Error("Please allow location permission. GPS coordinates are required before attaching photos."));
            return;
          }
          // Indoor / weak-GPS fallback using coarse network location
          navigator.geolocation.getCurrentPosition(
            onSuccess,
            () => reject(new Error("Could not acquire GPS location. Turn on device Location / GPS and try again.")),
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
          );
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
      );
    });
  }

  let serverSyncTimer = null;
  const syncedPhotoKeys = new Set();

  function scheduleServerSync(immediate = false) {
    if (!window.ChecksheetAutomation || !window.ChecksheetAutomation.getCurrentUser()) return;
    clearTimeout(serverSyncTimer);
    if (immediate) {
      syncActiveSubmissionToServer();
    } else {
      serverSyncTimer = setTimeout(syncActiveSubmissionToServer, 2000);
    }
  }

  async function syncActiveSubmissionToServer(showFeedback = false) {
    const submission = getActiveSubmission();
    if (!submission || !window.ChecksheetAutomation?.getCurrentUser()) return;
    try {
      const photoMap = await collectUnsyncedPhotoMap(submission);
      await window.ChecksheetAutomation.apiFetch(`/api/checksheets/${encodeURIComponent(submission.id)}`, {
        method: "PUT",
        body: JSON.stringify({ submission, photoMap })
      });
      Object.keys(photoMap).forEach((k) => syncedPhotoKeys.add(k));
      if (showFeedback) toast("Saved & synced to central server storage.");
    } catch {
      if (showFeedback) toast("Saved locally in browser (server sync offline).");
    }
  }

  async function collectUnsyncedPhotoMap(submission) {
    const map = {};
    for (const bucket of getPhotoBuckets(submission)) {
      for (const photo of bucket) {
        const key = getPhotoStorageKey(photo);
        if (!key || syncedPhotoKeys.has(key) || map[key]) continue;
        const src = await resolvePhotoSrc(photo);
        if (src && src.startsWith("data:image/")) {
          map[key] = src;
        }
      }
    }
    return map;
  }

  function persistActiveSubmission(showToast = false) {
    const submission = getActiveSubmission();
    if (!submission) return;
    submission.updatedAt = new Date().toISOString();
    updateSubmissionTitle(submission);
    saveState();
    scheduleServerSync(showToast);
    if (showToast) toast("Saving to browser & central server...");
  }

  function updateSubmissionTitle(submission) {
    submission.title = getReportDisplayTitle(submission);
  }

  function getStats(submission) {
    ensureSubmissionShape(submission);
    const reqPhotos = Object.values(submission.photoEvidence || {}).reduce(
      (sum, evidence) => sum + (evidence.photos?.length || 0),
      0
    );
    if (submission.templateId === REBOUND_HAMMER_TEMPLATE_ID) {
      const items = submission.templateSnapshot.sections.flatMap((section) => section.items);
      const complete = items.filter((item) => areReadingsComplete(getItemResponse(submission, item.id), item.readingCount)).length;
      return {
        total: items.length,
        ok: complete,
        notOk: 0,
        partial: 0,
        na: 0,
        pending: Math.max(0, items.length - complete),
        photos: reqPhotos
      };
    }
    if (submission.templateSnapshot.hoto) {
      const items = submission.templateSnapshot.sections.flatMap((section) => section.items)
        .filter((item) => !item.excludeFromStats && !item.commentOnly && !item.hideStatus);
      const responses = items.map((item) => getItemResponse(submission, item.id));
      const pass = responses.filter((response) => response.status === "Pass").length;
      const defect = responses.filter((response) => response.status === "Defect").length;
      const fail = responses.filter((response) => response.status === "Fail").length;
      const na = responses.filter((response) => response.status === "N/A").length;
      const photos = getPhotoBuckets(submission).reduce((sum, bucket) => sum + bucket.length, 0);
      return {
        total: items.length,
        ok: pass,
        notOk: defect + fail,
        partial: 0,
        na,
        pending: Math.max(0, items.length - pass - defect - fail - na),
        photos,
        pass,
        defect,
        fail
      };
    }
    const complianceDenominator = Math.floor(Number(submission.templateSnapshot.photoComplianceDenominator) || 0);
    if (complianceDenominator > 0) {
      const requirements = submission.templateSnapshot.photoRequirements || [];
      const daysDocumented = requirements.filter((requirement) =>
        (submission.photoEvidence[requirement.id]?.photos || []).length > 0
      ).length;
      return {
        total: complianceDenominator,
        ok: daysDocumented,
        notOk: 0,
        partial: 0,
        na: 0,
        pending: Math.max(0, complianceDenominator - daysDocumented),
        photos: reqPhotos,
        daysDocumented,
        compliancePercent: daysDocumented / complianceDenominator * 100
      };
    }
    if (PTW_TEMPLATE_CONFIG[submission.templateId]) {
      const items = submission.templateSnapshot.sections.flatMap((section) => section.items).filter((item) => !item.commentOnly && !item.hideStatus);
      const responses = items.map((item) => getItemResponse(submission, item.id));
      const yes = responses.filter((response) => response.status === "Yes").length;
      const no = responses.filter((response) => response.status === "No").length;
      const na = responses.filter((response) => response.status === "N/A").length;
      return {
        total: items.length,
        yes,
        no,
        na,
        pending: Math.max(0, items.length - yes - no - na),
        photos: reqPhotos
      };
    }
    const responses = Object.values(submission.itemResponses || {});
    const statusItems = submission.templateSnapshot.sections.flatMap((section) => section.items).filter((item) => !item.commentOnly && !item.hideStatus);
    const total = statusItems.length;
    const ok = responses.filter((response) => response.status === "OK").length;
    const notOk = responses.filter((response) => response.status === "Not OK").length;
    const na = responses.filter((response) => response.status === "N/A").length;
    const partial = responses.filter((response) => response.status === "Partial OK").length;
    const pending = Math.max(0, total - ok - notOk - na - partial);
    return { total, ok, notOk, partial, na, pending, photos: reqPhotos };
  }

  function getReadingValues(response, count) {
    return Array.from({ length: Number(count) || 0 }, (_, index) => response.readings?.[index] ?? "");
  }

  function calculateAveragePoint(readings) {
    const values = readings
      .map((value) => value === "" || value == null ? NaN : Number(value))
      .filter(Number.isFinite);
    return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
  }

  function formatAveragePoint(value) {
    return value == null ? "" : value.toFixed(2);
  }

  function areReadingsComplete(response, count) {
    const readings = getReadingValues(response, count);
    return readings.length === Number(count) && readings.every((value) =>
      value !== "" && value != null && Number.isFinite(Number(value))
    );
  }

  function getTemplateStats(template) {
    return {
      sections: template.sections?.length || 0,
      items: (template.sections || []).reduce((sum, section) => sum + (section.items?.length || 0), 0),
      photos: template.photoRequirements?.length || 0
    };
  }

  function renderSidebar() {
    const submission = getActiveSubmission();
    if (!submission) return;
    els.sidebarReportName.textContent = submission.title || "New audit";
    if (PTW_TEMPLATE_CONFIG[submission.templateId]) {
      els.sidebarMetrics.style.display = "none";
      els.sidebarMetrics.innerHTML = "";
      return;
    }
    els.sidebarMetrics.style.display = "";
    const stats = getStats(submission);
    const metrics = submission.templateSnapshot.hoto
      ? [
          ["Pass", stats.pass],
          ["Defect", stats.defect],
          ["Fail", stats.fail],
          ["Pending", stats.pending],
          ["Photos", stats.photos]
        ]
      : submission.templateSnapshot.photoComplianceDenominator
      ? [
          ["Days", `${stats.daysDocumented}/${stats.total}`],
          ["Compliance", `${stats.compliancePercent.toFixed(1)}%`],
          ["Photos", stats.photos]
        ]
      : submission.templateId === REBOUND_HAMMER_TEMPLATE_ID
        ? [["Complete", `${stats.ok}/${stats.total}`], ["Photos", stats.photos]]
        : [
            ["OK", stats.ok],
            ["Not OK", stats.notOk],
            ["Pending", stats.pending],
            ["Photos", stats.photos]
          ];
    if (stats.partial) metrics.splice(2, 0, ["Partial OK", stats.partial]);
    els.sidebarMetrics.innerHTML = metrics
      .map(
        ([label, value]) => `
          <div class="metric">
            <strong>${value}</strong>
            <span>${label}</span>
          </div>
        `
      )
      .join("");
  }

  async function importTemplateFile(file) {
    const extension = file.name.split(".").pop().toLowerCase();
    if (extension === "json") {
      const text = await file.text();
      return JSON.parse(text);
    }
    if (!window.XLSX) {
      throw new Error("Excel import library is still loading. Try again in a few seconds.");
    }
    const buffer = await file.arrayBuffer();
    const workbook = window.XLSX.read(buffer, { type: "array" });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = window.XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "" });
    return parseRowsToTemplate(rows, file.name);
  }

  function parseRowsToTemplate(rows, sourceName) {
    const cleanedRows = rows.map((row) => row.map((cell) => String(cell ?? "").trim()));
    const firstTextRow = cleanedRows.find((row) => row.some(Boolean)) || [];
    const name = firstTextRow[0] || sourceName.replace(/\.(xlsx|xls|csv)$/i, "");
    const siteFields = [];
    const sections = [];
    const photoRequirements = [];

    for (let i = 1; i < cleanedRows.length; i += 1) {
      const first = cleanedRows[i][0] || "";
      if (!first) continue;
      if (isSectionTitle(first) || isPhotoPlaceholder(first)) break;
      const label = first.split(":")[0].replace(/_+/g, "").trim();
      if (label && !siteFields.some((field) => field.label === label)) {
        siteFields.push({ id: slugify(label), label, type: "text" });
      }
    }

    let index = 0;
    while (index < cleanedRows.length) {
      const row = cleanedRows[index];
      const first = row[0] || "";

      if (isPhotoPlaceholder(first)) {
        const title = first.replace(/^\[?Photo Placeholder\s*\d*\s*:?\s*/i, "").replace(/\]?$/, "").trim();
        const requirementRow = cleanedRows[index + 1]?.[0] || "";
        photoRequirements.push({
          id: slugify(`photo-${title || photoRequirements.length + 1}`),
          title: title || `Photo Point ${photoRequirements.length + 1}`,
          requirement: requirementRow.replace(/^Requirement:\s*/i, "").trim(),
          limit: PHOTO_LIMIT
        });
        index += 2;
        continue;
      }

      if (isSectionTitle(first) && !/photographic documentation/i.test(first)) {
        const section = {
          id: slugify(first),
          title: first,
          description: "",
          items: []
        };
        const maybeDescription = cleanedRows[index + 1]?.[0] || "";
        const headerIndex = findHeaderRow(cleanedRows, index + 1);
        if (maybeDescription && headerIndex !== index + 1 && !isSectionTitle(maybeDescription)) {
          section.description = maybeDescription;
        }
        const headerRow = cleanedRows[headerIndex] || [];
        const inputLabel = headerRow[4] || "Remarks";
        let cursor = headerIndex + 1;
        while (cursor < cleanedRows.length) {
          const itemRow = cleanedRows[cursor];
          const itemId = itemRow[0] || "";
          const itemName = itemRow[1] || "";
          if (!itemId && !itemName) {
            cursor += 1;
            continue;
          }
          if (isSectionTitle(itemId) || isPhotoPlaceholder(itemId) || /^-{3,}/.test(itemId)) break;
          if (itemName) {
            section.items.push({
              id: itemId || `${sections.length + 1}.${section.items.length + 1}`,
              item: itemName,
              criteria: itemRow[2] || "",
              inputLabel
            });
          }
          cursor += 1;
        }
        if (section.items.length) sections.push(section);
        index = cursor;
        continue;
      }

      index += 1;
    }

    if (!sections.length) {
      throw new Error("No checklist rows were found. The sheet needs ID, checkpoint, criteria, status, and remarks columns.");
    }

    return normalizeTemplate({
      id: uid("tpl"),
      name,
      revision: "Imported",
      source: sourceName,
      siteFields: siteFields.length ? siteFields : defaultTemplate.siteFields,
      sections,
      photoRequirements
    });
  }

  function findHeaderRow(rows, start) {
    for (let index = start; index < Math.min(rows.length, start + 5); index += 1) {
      const row = rows[index].map((cell) => cell.toLowerCase());
      if (row.includes("id") && row.some((cell) => cell.includes("checkpoint"))) return index;
    }
    return start;
  }

  function isSectionTitle(value) {
    return /^\d+\.\s+\S/.test(value);
  }

  function isPhotoPlaceholder(value) {
    return /^\[?Photo Placeholder/i.test(value);
  }

  function normalizeTemplate(template) {
    if (!template.name) throw new Error("Template name is required.");
    const normalized = deepClone(template);
    normalized.id ||= uid("tpl");
    const omittedFieldIds = new Set(TEMPLATE_FIELD_OMISSIONS[normalized.id] || []);
    const forcedPhotoLimit = TEMPLATE_PHOTO_LIMITS[normalized.id];
    const templatePhotoLimit = Math.max(
      1,
      Math.min(PHOTO_LIMIT, Math.floor(Number(forcedPhotoLimit || normalized.photoLimit) || PHOTO_LIMIT))
    );
    normalized.photoLimit = templatePhotoLimit;
    const normalizedSiteFields = (normalized.siteFields?.length ? normalized.siteFields : defaultTemplate.siteFields).map((field) => ({
        id: field.id || slugify(field.label),
        label: field.label,
        type: field.type || "text",
        options: field.options || [],
        allowOther: Boolean(field.allowOther),
        otherLabel: field.otherLabel || "",
        required: Boolean(field.required),
        readOnly: Boolean(field.readOnly),
        autoFillFromPrevious: Array.isArray(field.autoFillFromPrevious)
          ? field.autoFillFromPrevious.map(String).filter(Boolean)
          : []
      }));
    normalized.siteFields = (normalized.siteFieldsMode === "exact"
      ? normalizedSiteFields
      : standardizeSiteFields(normalizedSiteFields)
    ).filter((field) => !omittedFieldIds.has(field.id));
    normalized.sections = (normalized.sections || []).map((section, sectionIndex) => ({
      id: section.id || slugify(section.title || `section-${sectionIndex + 1}`),
      title: section.title || `Section ${sectionIndex + 1}`,
      description: section.description || "",
      informational: Boolean(section.informational),
      prefixLines: Array.isArray(section.prefixLines) ? section.prefixLines.map(String).filter((line) => line.trim()) : [],
      items: (section.items || []).map((item, itemIndex) => ({
        id: String(item.id || `${sectionIndex + 1}.${itemIndex + 1}`),
        item: item.item || item.name || `Checkpoint ${itemIndex + 1}`,
        criteria: item.criteria || item.requirement || "",
        inputLabel: item.inputLabel || "Remarks",
        descriptionLabel: item.descriptionLabel || "",
        readingCount: Math.max(0, Math.floor(Number(item.readingCount) || 0)),
        averageLabel: item.averageLabel || "Average Point",
        curveValueLabel: item.curveValueLabel || "",
        commentOnly: Boolean(item.commentOnly),
        hideStatus: Boolean(item.hideStatus),
        statusOptions: Array.isArray(item.statusOptions) ? item.statusOptions.map(String).filter(Boolean) : [],
        answerLabel: item.answerLabel || "",
        answerType: ["select", "number", "textarea", "date", "text"].includes(item.answerType) ? item.answerType : "",
        answerOptions: Array.isArray(item.answerOptions) ? item.answerOptions.map(String) : [],
        answerPlaceholder: item.answerPlaceholder || "",
        condition: item.condition || "",
        mandatory: Boolean(item.mandatory),
        photoRequired: Boolean(item.photoRequired),
        photoLimit: Math.max(1, Math.floor(Number(item.photoLimit) || normalized.photoLimit)),
        excludeFromStats: Boolean(item.excludeFromStats)
      }))
    }));
    normalized.photoRequirements = (normalized.photoRequirements || []).map((requirement, index) => {
      const requestedLimit = Number(requirement.limit);
      const limit = forcedPhotoLimit || (Number.isFinite(requestedLimit) && requestedLimit > 0
        ? Math.min(templatePhotoLimit, Math.floor(requestedLimit))
        : templatePhotoLimit);
      return {
        id: requirement.id || slugify(requirement.title || `photo-${index + 1}`),
        title: requirement.title || `Photo Point ${index + 1}`,
        requirement: requirement.requirement || "",
        descriptionLabel: requirement.descriptionLabel || "",
        limit
      };
    });
    applyTemplateTextMigrations(normalized);
    assignHotoDisplayNumbers(normalized);
    return normalized;
  }

  function assignHotoDisplayNumbers(template) {
    if (!template?.hoto) return;
    let serial = 1;
    template.sections.forEach((section) => {
      section.items.forEach((item) => {
        item.displayNumber = String(serial++);
      });
    });
  }

  function applyTemplateTextMigrations(template) {
    applyFirstPhotoInstructionMigration(template);
    applyPtwDayPhotoMigration(template);
    applyElectricalEarthingMigration(template);
    if (!C2_C3_CIVIL_TEMPLATE_IDS.has(template.id)) return;
    template.sections.forEach((section) => {
      section.items.forEach((item) => {
        if (item.id === "5.1" && /concrete grade/i.test(item.item || "")) {
          item.criteria = UPDATED_CONCRETE_GRADE_CRITERIA;
        }
      });
    });
    const postConcretingSection = template.sections.find(
      (section) => section.id === "6-post-concreting-and-foundation-finish" || /^6\./.test(section.title || "")
    );
    if (!postConcretingSection) return;
    const existingCheckpoint = postConcretingSection.items.find((item) => item.id === FOUNDATION_VOLUME_CHECKPOINT.id);
    if (existingCheckpoint) {
      Object.assign(existingCheckpoint, FOUNDATION_VOLUME_CHECKPOINT);
      return;
    }
    postConcretingSection.items.push({ ...FOUNDATION_VOLUME_CHECKPOINT });
  }

  function applyElectricalEarthingMigration(template) {
    if (template.id !== "tpl-electrical-and-earthing-acceptance-checksheet") return;
    template.photoRequirements = (template.photoRequirements || []).filter((requirement) =>
      requirement.id !== "photo-11-fire-extinguisher"
    );
    const updates = {
      "photo-10-swtch-socket-installation": {
        title: "Photograph 10 - External Switch Socket Installation",
        requirement: "Photograph - 10 (External Switch Socket Installation; should be present outside of the rectifier canopy)"
      },
      "photo-13-gi-strip-terminations": {
        title: "Photograph 13 - GI/AL Earthing Strips terminations",
        requirement: "Photograph - 13 (GI/AL Earthing Strips terminations)"
      },
      "photo-16-gi-strip-routing": {
        title: "Photograph 16 - GI/AL Earthing Strips routing",
        requirement: "Photograph - 16 (GI/AL Earthing Strips routing)"
      }
    };
    template.photoRequirements.forEach((requirement) => {
      const update = updates[requirement.id];
      if (update) Object.assign(requirement, update);
    });
  }

  function applyFirstPhotoInstructionMigration(template) {
    const firstPhoto = template.photoRequirements?.[0];
    if (!firstPhoto) return;
    const label = `${firstPhoto.title || ""} ${firstPhoto.requirement || ""}`.toLowerCase();
    if (!/(in[\s-]*time|start selfie|audit in-time|site readiness)/i.test(label)) return;
    const needsPtw = PTW_PHOTO_TEMPLATE_IDS.has(template.id);
    firstPhoto.title = needsPtw ? IN_TIME_PTW_PHOTO_TITLE : IN_TIME_PHOTO_TITLE;
    firstPhoto.requirement = needsPtw ? IN_TIME_PTW_PHOTO_REQUIREMENT : IN_TIME_PHOTO_REQUIREMENT;
  }

  function applyPtwDayPhotoMigration(template) {
    if (!PTW_DAY_PHOTO_TEMPLATE_IDS.has(template.id)) return;
    const existingIds = new Set((template.photoRequirements || []).map((requirement) => requirement.id));
    const additions = PTW_DAY_PHOTO_REQUIREMENTS
      .filter((requirement) => !existingIds.has(requirement.id))
      .map((requirement) => ({ ...requirement }));
    if (additions.length) template.photoRequirements.splice(Math.min(1, template.photoRequirements.length), 0, ...additions);
  }

  function standardizeSiteFields(fields) {
    const standardized = STANDARD_SITE_FIELDS.map((field) => deepClone(field));
    const existingIds = new Set(standardized.map((field) => field.id));
    fields.forEach((field) => {
      const label = field.label || "";
      const normalizedLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (shouldRemoveOrStandardizeField(normalizedLabel)) return;
      const id = field.id || slugify(label);
      if (existingIds.has(id)) return;
      existingIds.add(id);
      standardized.push({ ...field, id, label });
    });
    return standardized;
  }

  function shouldRemoveOrStandardizeField(label) {
    if (!label) return true;
    if (label.includes("solution type")) return true;
    if (label.includes("indus id") || label.includes("indus site id")) return true;
    if (label.includes("site id") || label.includes("site name")) return true;
    if (label.includes("country") && label.includes("tower height")) return true;
    if (label === "country" || label.includes("country circle") || label.includes("circle name")) return true;
    if (label.includes("site type")) return true;
    if (label.includes("quality audit agency") || label === "quality agency") return true;
    if (label.includes("date of audit") || label.includes("date of inspection")) return true;
    if (label.includes("audit start time") || label.includes("audit end time")) return true;
    if (label.includes("audit engineer") || label.includes("auditer name")) return true;
    if (label.includes("build partner")) return true;
    return false;
  }

  async function renderPrintReport(submission) {
    ensureSubmissionShape(submission);
    const template = submission.templateSnapshot;
    const stats = getStats(submission);
    const metaRows = template.siteFields
      .map((field) => field.type === "personnel"
        ? renderPrintPersonnel(field, submission.meta[field.id])
        : `<div><strong>${escapeHtml(field.label)}:</strong> ${escapeHtml(submission.meta[field.id] || "-")}</div>`)
      .join("");
    const metaHeading = template.siteFieldsHeading
      ? `<h2 class="print-meta-heading">${escapeHtml(template.siteFieldsHeading)}</h2>`
      : "";
    const sectionHtml = template.sections
      .map((section) => {
        if (section.informational) {
          return `
            <section class="print-section print-info-section">
              <h2>${escapeHtml(section.title)}</h2>
              ${section.description ? `<p>${escapeHtml(section.description)}</p>` : ""}
              ${section.prefixLines.length ? `
                <div class="print-prefix-lines">
                  ${section.prefixLines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
                </div>
              ` : ""}
            </section>
          `;
        }
        if (section.items.some((item) => item.readingCount)) {
          const rows = section.items.map((item) => {
            const response = getItemResponse(submission, item.id);
            const readings = getReadingValues(response, item.readingCount);
            const average = calculateAveragePoint(readings);
            const readingCells = readings.map((value, index) =>
              `<span><strong>R${index + 1}</strong> ${escapeHtml(value || "-")}</span>`
            ).join("");
            return `
              <tr>
                <td>${escapeHtml(item.item)}</td>
                <td><div class="print-reading-values">${readingCells}</div></td>
                <td>${escapeHtml(formatAveragePoint(average) || "-")}</td>
                <td>${escapeHtml(response.curveValue || "-")}</td>
              </tr>
            `;
          }).join("");
          return `
            <section class="print-section">
              <h2>${escapeHtml(section.title)}</h2>
              <table class="print-table print-reading-table">
                <thead><tr><th>Pit / Test Area</th><th>Readings 1-10</th><th>Average Point</th><th>Curve Value</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>
            </section>
          `;
        }
        const rows = section.items
          .map((item) => {
            const response = getItemResponse(submission, item.id);
            const remarks = [
              item.descriptionLabel && response.description ? `${item.descriptionLabel}: ${response.description}` : "",
              response.remarks || ""
            ].filter(Boolean).join("\n");
            return `
              <tr>
                <td>${escapeHtml(getCheckpointSerial(template, item))}</td>
                <td><strong>${escapeHtml(item.item)}</strong><br />${escapeHtml(item.criteria)}</td>
                <td>${escapeHtml(item.commentOnly || item.hideStatus ? "-" : response.status || "Pending")}</td>
                ${template.hasRecordedValues ? `<td>${escapeHtml(response.value || "-")}</td>` : ""}
                <td>${escapeHtml(remarks || "-")}</td>
              </tr>
            `;
          })
          .join("");
        return `
          <section class="print-section">
            <h2>${escapeHtml(section.title)}</h2>
            ${section.description ? `<p>${escapeHtml(section.description)}</p>` : ""}
            <table class="print-table ${template.hasRecordedValues ? "print-hoto-table" : ""}">
              <thead>
                <tr><th>${template.hoto ? "S. No." : "ID"}</th><th>Checkpoint / Requirement</th><th>Status</th>${template.hasRecordedValues ? "<th>Recorded Value</th>" : ""}<th>Remarks / Actual Value</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </section>
        `;
      })
      .join("");

    const checkpointPhotoHtml = template.hoto
      ? await Promise.all(template.sections.flatMap((section) => section.items)
          .filter((item) => getItemResponse(submission, item.id).photos?.length)
          .map(async (item) => {
            const photos = await Promise.all(getItemResponse(submission, item.id).photos.map(async (photo) => {
              const src = await resolvePhotoSrc(photo);
              return `<div class="print-photo"><div class="photo-image-frame"><img src="${escapeAttr(src)}" alt="Checkpoint ${escapeAttr(getCheckpointSerial(template, item))} evidence photo" /></div></div>`;
            }));
            return `<div class="print-photo-group"><h2>${escapeHtml(getCheckpointSerial(template, item))}. ${escapeHtml(item.item)}</h2><div class="print-photos">${photos.join("")}</div></div>`;
          }))
      : [];
    const photoRequirementHtml = template.photoRequirements?.length
      ? await Promise.all(
          template.photoRequirements.map(async (requirement) => {
            const evidence = getPhotoEvidence(submission, requirement.id);
            const descriptionHtml = evidence.description?.trim()
              ? `<p><strong>${escapeHtml(requirement.descriptionLabel || "Description")}:</strong> ${escapeHtml(evidence.description)}</p>`
              : "";
            const photos = await Promise.all(
              (evidence.photos || []).map(async (photo) => {
                const src = await resolvePhotoSrc(photo);
                return `
                  <div class="print-photo">
                    <div class="photo-image-frame">
                      <img src="${escapeAttr(src)}" alt="Captured evidence photo" />
                    </div>
                  </div>
                `;
              })
            );
            return `
              <div class="print-photo-group">
                <h2>${escapeHtml(requirement.title)}</h2>
                <p>${escapeHtml(requirement.requirement)}</p>
                ${descriptionHtml}
                <div class="print-photos">${photos.join("") || "<p>No photos attached.</p>"}</div>
              </div>
            `;
          })
        )
      : [];
    const photoGroups = [...checkpointPhotoHtml, ...photoRequirementHtml];
    const photoSection = photoGroups.length
      ? `
        <section class="print-section print-photo-documentation ${TEMPLATE_PHOTO_LIMITS[template.id] === 1 ? "print-photo-two-up" : ""}">
          <h2>Photographic Documentation</h2>
          ${photoGroups.join("")}
        </section>
      `
      : "";

    const printSummary = template.photoComplianceDenominator
      ? [
          ["Curing Days Documented", `${stats.daysDocumented}/${stats.total}`],
          ["Photos Submitted", stats.photos],
          ["Curing Compliance", `${stats.compliancePercent.toFixed(1)}%`]
        ]
      : template.id === REBOUND_HAMMER_TEMPLATE_ID
        ? [
            ["Test Areas", stats.total],
            ["Complete", stats.ok],
            ["Awaiting Readings", stats.pending],
            ["Photos", stats.photos]
          ]
        : template.hoto
          ? [
              ["Total Checkpoints", stats.total],
              ["Pass", stats.pass],
              ["Defect", stats.defect],
              ["Fail", stats.fail],
              ["N/A", stats.na],
              ["Pending", stats.pending],
              ["Photos", stats.photos]
            ]
          : PTW_TEMPLATE_CONFIG[template.id]
          ? [
              ["Total", stats.total],
              ["Yes", stats.yes],
              ["No", stats.no],
              ["N/A", stats.na],
              ["Pending", stats.pending],
              ["Photos", stats.photos]
            ]
        : [
            ["Total", stats.total],
            ["OK", stats.ok],
            ["Not OK", stats.notOk],
            ...(stats.partial ? [["Partial OK", stats.partial]] : []),
            ["Pending", stats.pending],
            ["Photos", stats.photos]
          ];
    const printSummaryHtml = `
      <div class="print-summary">
        ${printSummary.map(([label, value]) => `<div><strong>${escapeHtml(label)}</strong><br />${escapeHtml(value)}</div>`).join("")}
      </div>
    `;

    els.printRoot.innerHTML = `
      <div class="print-cover">
        <h1>${escapeHtml(template.name)}</h1>
        <div class="print-meta">
          ${metaHeading}
          ${metaRows}
          <div><strong>Report Generated:</strong> ${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
          <div><strong>Draft Last Updated:</strong> ${escapeHtml(formatDateTime(submission.updatedAt))}</div>
        </div>
      </div>
      ${printSummaryHtml}
      ${sectionHtml}
      ${photoSection}
    `;
    await hydratePrintPhotoFrames(els.printRoot);
  }

  async function hydratePrintPhotoFrames(root) {
    const images = Array.from(root.querySelectorAll(".photo-image-frame img"));
    await Promise.all(
      images.map((image) => {
        if (image.complete) {
          updatePhotoFrameOrientation(image);
          return Promise.resolve();
        }
        return new Promise((resolve) => {
          image.addEventListener("load", () => {
            updatePhotoFrameOrientation(image);
            resolve();
          }, { once: true });
          image.addEventListener("error", resolve, { once: true });
        });
      })
    );
  }

  function statusPill(status) {
    const statusClasses = {
      OK: "status-ok",
      Pass: "status-ok",
      "Not OK": "status-not-ok",
      Defect: "status-not-ok",
      Fail: "status-not-ok",
      "Partial OK": "status-partial",
      "N/A": "status-na"
    };
    const className = statusClasses[status] || "status-pending";
    return `<span class="status-pill ${className}">${escapeHtml(status || "Pending")}</span>`;
  }

  function formatDateTime(value) {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  function formatPhotoStampDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date);
  }

  function formatPhotoCoordinates(location) {
    const latitude = Number(location?.latitude);
    const longitude = Number(location?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return "";
    return `Lat ${latitude.toFixed(6)}, Long ${longitude.toFixed(6)}`;
  }

  function renderPrintPersonnel(field, value) {
    const people = normalizePersonnelRows(value);
    const filledPeople = people.filter((person) =>
      [person.name, person.trained, person.trainingName, person.certificateNumber].some((item) => item.trim())
    );
    const legacyDetails = people.map((person) => person.legacyDetails).filter(Boolean).join("\n");
    if (!filledPeople.length && !legacyDetails) {
      return `<div><strong>${escapeHtml(field.label)}:</strong> -</div>`;
    }
    const rows = filledPeople.map((person) => `
      <tr>
        <td>${escapeHtml(person.name || "-")}</td>
        <td>${escapeHtml(person.trained || "-")}</td>
        <td>${escapeHtml(person.trainingName || "-")}</td>
        <td>${escapeHtml(person.certificateNumber || "-")}</td>
      </tr>
    `).join("");
    return `
      <div class="print-meta-personnel">
        <strong>${escapeHtml(field.label)}:</strong>
        ${filledPeople.length ? `
          <table class="print-personnel-table">
            <thead><tr><th>Name</th><th>Trained</th><th>Training Name</th><th>Training Certificate Number</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        ` : ""}
        ${legacyDetails ? `<p><strong>Previously entered details:</strong> ${escapeHtml(legacyDetails)}</p>` : ""}
      </div>
    `;
  }

  function drawPhotoStamp(context, width, height, capturedAt, location) {
    const lines = [formatPhotoStampDateTime(capturedAt), formatPhotoCoordinates(location)].filter(Boolean);
    if (!lines.length) return;

    const padding = Math.max(10, Math.round(Math.min(width, height) * 0.018));
    const fontSize = Math.max(16, Math.round(Math.min(width, height) * 0.026));
    const lineHeight = Math.round(fontSize * 1.35);
    context.save();
    context.font = `600 ${fontSize}px Arial, sans-serif`;
    const textWidth = Math.max(...lines.map((line) => context.measureText(line).width));
    const boxWidth = Math.min(width - padding * 2, Math.ceil(textWidth) + padding * 2);
    const boxHeight = lineHeight * lines.length + padding * 2;
    const boxX = padding;
    const boxY = height - padding - boxHeight;

    context.fillStyle = "rgba(15, 23, 42, 0.68)";
    context.fillRect(boxX, boxY, boxWidth, boxHeight);
    context.fillStyle = "#ffffff";
    context.textBaseline = "middle";
    lines.forEach((line, index) => {
      context.fillText(line, boxX + padding, boxY + padding + lineHeight * (index + 0.5));
    });
    context.restore();
  }

  function refreshIcons() {
    if (window.lucide) window.lucide.createIcons();
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  function requestPersistentStorage() {
    if (!navigator.storage?.persist) return;
    navigator.storage.persist().catch(() => {});
  }

  function toast(message) {
    const oldToast = document.querySelector(".toast");
    if (oldToast) oldToast.remove();
    const element = document.createElement("div");
    element.className = "toast";
    element.textContent = message;
    Object.assign(element.style, {
      position: "fixed",
      right: "18px",
      bottom: "18px",
      padding: "12px 14px",
      background: "#17202a",
      color: "#fff",
      borderRadius: "8px",
      boxShadow: "0 10px 30px rgba(15,23,42,.18)",
      zIndex: 1000
    });
    document.body.appendChild(element);
    setTimeout(() => element.remove(), 2200);
  }

  function downloadJson(value, filename) {
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportSubmissionExcel(submission) {
    if (!window.XLSX) {
      toast("Excel export is unavailable. Check your internet connection and reload the app.");
      return;
    }
    ensureSubmissionShape(submission);
    const template = submission.templateSnapshot;
    const stats = getStats(submission);
    const workbook = window.XLSX.utils.book_new();
    const summaryRows = [
      ["Checklist", template.name],
      ["Report Title", getReportDisplayTitle(submission)],
      ["Generated", new Date().toISOString()],
      ...template.siteFields.map((field) => [field.label, submission.meta[field.id] || ""]),
      ["Total Checkpoints", stats.total],
      ...(template.hoto
        ? [["Pass", stats.pass], ["Defect", stats.defect], ["Fail", stats.fail], ["N/A", stats.na]]
        : [["OK", stats.ok], ["Not OK", stats.notOk], ["N/A", stats.na]]),
      ["Pending", stats.pending],
      ["Photos", stats.photos]
    ];
    const checkpointRows = [[
      "Section", template.hoto ? "S. No." : "Checkpoint ID", "Checkpoint", "Acceptance Criteria", "Mandatory", "Condition",
      "Recorded Value", "Status", "Remarks", "Photo Count"
    ]];
    const photoRows = [["Photo Point", template.hoto ? "S. No." : "Checkpoint ID", "Captured At", "Latitude", "Longitude", "Upload Status"]];

    template.sections.forEach((section) => {
      section.items.forEach((item) => {
        const response = getItemResponse(submission, item.id);
        checkpointRows.push([
          section.title,
          getCheckpointSerial(template, item),
          item.item,
          item.criteria,
          item.mandatory ? "Yes" : "No",
          item.condition,
          response.value || "",
          response.status || "Pending",
          [response.description, response.remarks].filter(Boolean).join("\n"),
          response.photos?.length || 0
        ]);
        (response.photos || []).forEach((photo) => photoRows.push([
          item.item,
          getCheckpointSerial(template, item),
          photo.capturedAt || "",
          photo.location?.latitude ?? "",
          photo.location?.longitude ?? "",
          "Uploaded"
        ]));
      });
    });
    (template.photoRequirements || []).forEach((requirement) => {
      const photos = getPhotoEvidence(submission, requirement.id).photos || [];
      if (!photos.length) photoRows.push([requirement.title, "", "", "", "", "Not uploaded"]);
      photos.forEach((photo) => photoRows.push([
        requirement.title,
        "",
        photo.capturedAt || "",
        photo.location?.latitude ?? "",
        photo.location?.longitude ?? "",
        "Uploaded"
      ]));
    });

    window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.aoa_to_sheet(summaryRows), "Audit Summary");
    window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.aoa_to_sheet(checkpointRows), "Checkpoints");
    window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.aoa_to_sheet(photoRows), "Photo Evidence");
    const fileName = `${getReportFilenameBase(submission)}.xlsx`;
    window.XLSX.writeFile(workbook, fileName);
  }

  function uid(prefix) {
    const random = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    return `${prefix}-${random}`;
  }

  function slugify(value) {
    return String(value || "item")
      .trim()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 72);
  }

  function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function updateFinalSubtabBadge(submission) {
    if (!submission) return;
    const indusId = getSubmissionIndusId(submission);
    const isUg = String(indusId || "").trim().toUpperCase().startsWith("UG-");
    if (els.finalSubtabBadge) {
      if (submission.finalSubmission) {
        els.finalSubtabBadge.textContent = "Submitted";
      } else if (isUg) {
        els.finalSubtabBadge.textContent = "UG- Mail Ready";
      } else {
        els.finalSubtabBadge.textContent = "UG- Only";
      }
    }
    if (els.finalStepCtaBox) {
      els.finalStepCtaBox.classList.toggle("hidden", !isUg);
    }
  }

  async function collectSubmissionPhotoMap(submission) {
    const map = {};
    const buckets = getPhotoBuckets(submission);
    for (const bucket of buckets) {
      for (const photo of bucket) {
        const key = getPhotoStorageKey(photo);
        if (!key || map[key]) continue;
        const src = await resolvePhotoSrc(photo);
        if (src && src.startsWith("data:image/")) {
          map[key] = src;
        }
      }
    }
    return map;
  }

  async function renderFinalSubmissionTab(submission, useGemini = false) {
    if (!els.fillPaneFinal) return;
    ensureSubmissionShape(submission);
    const user = window.ChecksheetAutomation?.getCurrentUser() || {};
    const indusId = getSubmissionIndusId(submission);
    const isUg = String(indusId || "").trim().toUpperCase().startsWith("UG-");
    const mailRecipients = ["rajendra.singh1@industowers.com", "qesh.uganda@industowers.com"];

    els.fillPaneFinal.innerHTML = `<section class="panel"><p class="muted">Running AI Readiness Audit for ${escapeHtml(submission.templateSnapshot.name)}...</p></section>`;

    let aiAudit = latestAiAuditCache.get(submission.id);
    if (!aiAudit || useGemini) {
      try {
        if (window.ChecksheetAutomation) {
          const res = await window.ChecksheetAutomation.apiFetch("/api/ai/readiness", {
            method: "POST",
            body: JSON.stringify({ submission, useGemini })
          });
          aiAudit = res.audit;
          latestAiAuditCache.set(submission.id, aiAudit);
        }
      } catch (err) {
        aiAudit = null;
      }
    }

    // Refresh local audit each time Final tab opens unless Gemini summary was just requested
    if (!useGemini && window.ChecksheetAutomation) {
      try {
        const res = await window.ChecksheetAutomation.apiFetch("/api/ai/readiness", {
          method: "POST",
          body: JSON.stringify({ submission, useGemini: false })
        });
        aiAudit = res.audit;
        latestAiAuditCache.set(submission.id, aiAudit);
      } catch {
        // keep cached if offline
      }
    }

    const priorReceipt = submission.finalSubmission;
    const snags = aiAudit?.snags || [];
    const warnings = aiAudit?.warnings || [];

    els.fillPaneFinal.innerHTML = `
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h3>Final Checksheet Submission — ${escapeHtml(submission.templateSnapshot.name)}</h3>
            <p>Indus ID: <strong>${escapeHtml(indusId || "(Not entered)")}</strong> · Site: <strong>${escapeHtml(aiAudit?.siteName || submission.meta?.site_name || "-")}</strong></p>
          </div>
          <button class="ghost-button" type="button" id="back-to-entry-btn">
            <i data-lucide="arrow-left"></i>
            Back to Checksheet
          </button>
        </div>

        <div class="ug-banner ${isUg ? "ug-banner-ok" : "ug-banner-skip"}">
          <div>
            <strong>${isUg ? "UG- Indus ID Verified — Final Submission & Auto-Mail Enabled" : "Final Submit Disabled (Indus ID does not start with UG-)"}</strong>
            <p class="muted" style="margin:4px 0 0;color:inherit;">
              ${
                isUg
                  ? `Submitting this checksheet will generate the PDF report and automatically email it (via basic sender <code>raj.man.anusha@gmail.com</code>) to: ${escapeHtml(mailRecipients.join(" & "))}.`
                  : `Indus ID is currently <code>${escapeHtml(indusId || "empty")}</code>. Final Checksheet Submission &amp; Auto-Mail are enabled only for Indus IDs starting with <code>UG-</code>. You can still use Export PDF / Export Excel from the top bar.`
              }
            </p>
          </div>
        </div>

        ${aiAudit ? `
          <div class="ai-score-grid">
            <div class="ai-stat-card"><strong>${escapeHtml(aiAudit.readinessScore)}%</strong><span>AI Readiness Score</span></div>
            <div class="ai-stat-card"><strong>${escapeHtml(aiAudit.riskLevel)}</strong><span>Audit Risk Level</span></div>
            <div class="ai-stat-card"><strong>${escapeHtml(aiAudit.counts?.ok ?? 0)} / ${escapeHtml(aiAudit.counts?.total ?? 0)}</strong><span>Compliant Checkpoints</span></div>
            <div class="ai-stat-card"><strong>${escapeHtml(aiAudit.counts?.snags ?? 0)}</strong><span>Open Snags / Defects</span></div>
            <div class="ai-stat-card"><strong>${escapeHtml(aiAudit.counts?.photos ?? 0)}</strong><span>Geo-Tagged Photos</span></div>
          </div>

          <div class="ai-summary-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <h4><i data-lucide="sparkles"></i> AI Executive Audit Summary (${escapeHtml(aiAudit.source || "built-in-ai")})</h4>
              <button class="mini-ai-btn" type="button" id="ai-gemini-summary-btn">
                <i data-lucide="wand-2"></i> Enhance with Gemini AI
              </button>
            </div>
            <p style="margin:8px 0 0;">${escapeHtml(aiAudit.executiveSummary)}</p>
          </div>

          ${warnings.length ? `
            <div style="margin-bottom:14px;">
              <strong>Pre-Submission AI Findings (${warnings.length}):</strong>
              <ul class="ai-warnings-list">
                ${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}
              </ul>
            </div>
          ` : ""}

          <div style="margin-bottom:18px;">
            <h4 style="margin:0 0 8px;">AI Snag &amp; Corrective Action Plan (${snags.length})</h4>
            ${
              snags.length
                ? `<div style="overflow-x:auto;">
                    <table class="snag-table">
                      <thead><tr><th>ID</th><th>Checkpoint</th><th>Status / Severity</th><th>Recommended Corrective Action</th></tr></thead>
                      <tbody>
                        ${snags.map((snag) => `
                          <tr>
                            <td>${escapeHtml(snag.id)}</td>
                            <td>
                              <strong>${escapeHtml(snag.checkpoint)}</strong><br/>
                              <span class="muted">${escapeHtml(snag.remarks)}</span>
                              ${snag.remarks === "No remarks entered" ? `
                                <div style="margin-top:4px;">
                                  <button class="mini-ai-btn" type="button" data-ai-fill-snag="${escapeAttr(snag.id)}">
                                    <i data-lucide="sparkles"></i> AI Suggest Remark
                                  </button>
                                </div>
                              ` : ""}
                            </td>
                            <td class="${snag.severity === "High" ? "severity-high" : "severity-medium"}">${escapeHtml(snag.status)} · ${escapeHtml(snag.severity)}</td>
                            <td>${escapeHtml(snag.recommendedAction)}</td>
                          </tr>
                        `).join("")}
                      </tbody>
                    </table>
                  </div>`
                : `<p class="muted">No Not OK / Defect / Fail items detected.</p>`
            }
          </div>
        ` : ""}

        ${isUg ? `
          <form id="final-submission-form" class="final-submit-box">
            <div class="field-grid">
              <div class="field-control">
                <label>Submitted By (Engineer / User Name) *</label>
                <input id="final-submitted-by-input" type="text" value="${escapeAttr(submission.meta?.audit_engineer || submission.meta?.auditer_name || localStorage.getItem("civil-checksheet-last-engineer") || "")}" placeholder="Enter your name" required />
              </div>
              <div class="field-control">
                <label>Final Submission Remarks / Handover Notes</label>
                <input id="final-remarks-input" type="text" value="${escapeAttr(priorReceipt?.finalRemarks || "")}" placeholder="Optional handover summary or escalation note" />
              </div>
            </div>

            <label class="checkbox-line">
              <input id="final-confirm-checkbox" type="checkbox" required />
              <span>I confirm that all site details, checkpoint statuses, and geo-tagged photos are accurate and ready for final submission &amp; UG- auto-mail.</span>
            </label>

            <div class="inline-actions">
              <button class="primary-button" id="final-submit-btn" type="submit">
                <i data-lucide="send"></i>
                Submit Final Checksheet &amp; Auto-Mail PDF
              </button>
            </div>
          </form>
        ` : ""}

        ${priorReceipt ? `
          <div class="submission-receipt" id="final-submission-receipt">
            <strong>Final Submission Recorded — Receipt ${escapeHtml(priorReceipt.receiptId)}</strong>
            <span>Submitted At: ${escapeHtml(formatDateTime(priorReceipt.submittedAt))} by ${escapeHtml(priorReceipt.submittedByName || "-")}</span>
            <span>Mail Status: ${escapeHtml(priorReceipt.mailMessage || priorReceipt.mailStatus || "Completed")}</span>
            <div class="inline-actions">
              ${priorReceipt.pdfDownloadUrl ? `
                <button class="secondary-button" type="button" id="download-submitted-pdf-btn">
                  <i data-lucide="file-down"></i>
                  Download Submitted PDF (${escapeHtml(priorReceipt.pdfFileName || "Report.pdf")})
                </button>
              ` : ""}
              ${priorReceipt.mailStatus === "queued_outbox" ? `
                <button class="primary-button" type="button" id="open-admin-mail-setup-btn">
                  <i data-lucide="mail"></i>
                  Configure Mail / Send Queued Email
                </button>
              ` : ""}
            </div>
          </div>
        ` : ""}
      </section>
    `;

    els.fillPaneFinal.querySelector("#back-to-entry-btn")?.addEventListener("click", () => {
      activeFillSubtab = "entry";
      renderFill();
    });

    els.fillPaneFinal.querySelector("#ai-gemini-summary-btn")?.addEventListener("click", () => {
      renderFinalSubmissionTab(submission, true);
    });

    els.fillPaneFinal.querySelectorAll("[data-ai-fill-snag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const snagId = btn.dataset.aiFillSnag;
        const snag = snags.find((s) => String(s.id) === String(snagId));
        const item = submission.templateSnapshot.sections
          .flatMap((sec) => sec.items)
          .find((it) => String(getCheckpointSerial(submission.templateSnapshot, it)) === String(snagId));
        if (!item || !snag) return;
        const resp = getItemResponse(submission, item.id);
        resp.remarks = `Observation: ${item.item} marked ${snag.status}. Action required: ${snag.recommendedAction}`;
        persistActiveSubmission(false);
        toast(`AI remark applied to checkpoint ${snagId}.`);
        renderFinalSubmissionTab(submission, false);
      });
    });

    els.fillPaneFinal.querySelector("#download-submitted-pdf-btn")?.addEventListener("click", async () => {
      try {
        await window.ChecksheetAutomation.downloadProtectedPdf(priorReceipt.pdfDownloadUrl, priorReceipt.pdfFileName);
      } catch (err) {
        alert(err.message);
      }
    });

    els.fillPaneFinal.querySelector("#open-admin-mail-setup-btn")?.addEventListener("click", () => {
      activeTab = "admin";
      render();
    });

    els.fillPaneFinal.querySelector("#final-submission-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!validateSubmissionForExport(submission)) return;
      const submitBtn = els.fillPaneFinal.querySelector("#final-submit-btn");
      const submittedBy = (els.fillPaneFinal.querySelector("#final-submitted-by-input")?.value || "").trim() || "Field Engineer";
      localStorage.setItem("civil-checksheet-last-engineer", submittedBy);
      const finalRemarks = els.fillPaneFinal.querySelector("#final-remarks-input")?.value || "";
      submitBtn.disabled = true;
      submitBtn.textContent = "Generating PDF & Submitting...";
      try {
        persistActiveSubmission(false);
        const photoMap = await collectSubmissionPhotoMap(submission);
        const result = await window.ChecksheetAutomation.apiFetch("/api/submissions/final-submit", {
          method: "POST",
          body: JSON.stringify({ submission, photoMap, finalRemarks, submittedBy })
        });
        submission.finalSubmission = {
          ...result.finalSubmission,
          mailStatus: result.mailResult?.status,
          mailMessage: result.mailResult?.message,
          pdfFileName: result.pdfFileName,
          pdfDownloadUrl: result.pdfDownloadUrl
        };
        saveState();
        updateFinalSubtabBadge(submission);
        if (result.pdfBase64) {
          window.ChecksheetAutomation.downloadBase64Pdf(result.pdfBase64, result.pdfFileName);
        }
        toast(result.mailResult?.message || "Final checksheet submitted!");
        renderFinalSubmissionTab(submission, false);
      } catch (err) {
        alert(err.message || "Final submission failed.");
        submitBtn.disabled = false;
        submitBtn.textContent = isUg ? "Submit Final Checksheet & Auto-Mail PDF" : "Submit Final Checksheet & Generate PDF";
      }
    });

    refreshIcons();
  }

  async function renderServerSubmissionArchive() {
    if (!els.serverSubmissionsList || !window.ChecksheetAutomation) return;
    try {
      const query = (els.reportSearch?.value || "").trim().toLowerCase();
      const data = await window.ChecksheetAutomation.apiFetch("/api/checksheets");
      const list = (data.checksheets || []).filter((item) => {
        if (!query) return true;
        return [
          item.indusId,
          item.siteName,
          item.templateName,
          item.ownerFullName,
          item.ownerUsername,
          item.status
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);
      });
      if (!list.length) {
        els.serverSubmissionsList.innerHTML = `<div class="empty-state">No filled checksheets found on central server storage.</div>`;
        return;
      }
      els.serverSubmissionsList.innerHTML = list.map((item) => `
        <article class="report-item">
          <div>
            <h3>${escapeHtml(item.indusId || "No Indus ID")} — ${escapeHtml(item.siteName || "Unnamed Site")} (${escapeHtml(item.templateName)})</h3>
            <p class="muted">Filled by <strong>${escapeHtml(item.ownerFullName || item.ownerUsername || "Field Engineer")}</strong> · Updated ${escapeHtml(formatDateTime(item.updatedAt))}</p>
            <div class="tag-row">
              <span class="tag">${item.status === "submitted" ? "Submitted" : "Draft"}</span>
              ${item.readinessScore != null ? `<span class="tag">Readiness ${escapeHtml(item.readinessScore)}%</span>` : ""}
              <span class="tag">${escapeHtml(item.snagCount || 0)} Snags</span>
              <span class="tag">${escapeHtml(item.photoCount || 0)} Photos</span>
              ${item.mailStatus ? `<span class="tag">${escapeHtml(item.mailStatus)}</span>` : ""}
            </div>
          </div>
          <div class="row-actions">
            <button class="secondary-button" type="button" data-server-open="${escapeAttr(item.id)}">
              <i data-lucide="folder-open"></i> Open
            </button>
            <button class="ghost-button" type="button" data-server-pdf-id="${escapeAttr(item.id)}" data-server-pdf-name="${escapeAttr(item.pdfFileName || `${item.indusId || "Checksheet"}_${item.siteName || "Site"}.pdf`)}">
              <i data-lucide="file-down"></i> PDF
            </button>
          </div>
        </article>
      `).join("");

      els.serverSubmissionsList.querySelectorAll("[data-server-open]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.serverOpen;
          try {
            const res = await window.ChecksheetAutomation.apiFetch(`/api/checksheets/${encodeURIComponent(id)}`);
            const loaded = res.submission;
            const photoMap = res.photoMap || {};
            for (const [key, src] of Object.entries(photoMap)) {
              photoSrcCache.set(key, src);
              syncedPhotoKeys.add(key);
              await putPhotoSrc(key, src).catch(() => {});
            }
            const idx = state.submissions.findIndex((s) => s.id === loaded.id);
            if (idx >= 0) state.submissions[idx] = loaded;
            else state.submissions.unshift(loaded);
            state.activeSubmissionId = loaded.id;
            saveState();
            activeTab = "fill";
            activeFillSubtab = "entry";
            render();
            toast("Checksheet loaded from central server storage.");
          } catch (err) {
            alert(err.message);
          }
        });
      });

      els.serverSubmissionsList.querySelectorAll("[data-server-pdf-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.serverPdfId;
          const fileName = btn.dataset.serverPdfName || "Checksheet.pdf";
          try {
            const token = localStorage.getItem("civil-checksheet-auth-token-v1") || "";
            const response = await fetch(`/api/checksheets/${encodeURIComponent(id)}/pdf`, {
              method: "POST",
              headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            if (!response.ok) throw new Error("Failed to generate PDF from server.");
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
          } catch (err) {
            alert(err.message);
          }
        });
      });
      refreshIcons();
    } catch {
      els.serverSubmissionsList.innerHTML = `<div class="empty-state">Could not load central server storage.</div>`;
    }
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }
})();
