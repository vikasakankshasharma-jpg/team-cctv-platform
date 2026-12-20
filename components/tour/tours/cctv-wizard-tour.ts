import type { PageTourConfig } from "../tour.types";

export const cctvWizardTour: PageTourConfig = {
  pageId: "cctv-quotation-wizard",
  autoStart: false,
  steps: [
    // Step 0: Welcome / Choice
    {
      id: "setup-choice",
      activeStep: 0,
      target: "[data-tour='setup-choice']",
      title: {
        key: "tour_wz_setup_title",
        fallback: "1. Easy Guided Setup (Recommended)",
      },
      description: {
        key: "tour_wz_setup_desc",
        fallback:
          "Answer 4 simple questions about your property and camera counts. Our AI automatically builds a 100% compatible package with genuine hardware and 18% GST.",
      },
      actionPrompt: {
        key: "tour_wz_setup_action",
        fallback: "Tap Guided Setup to start, or tap Next to see Custom Build.",
      },
      nextLabel: {
        key: "tour_wz_next_custom",
        fallback: "Next: Custom Build",
      },
    },
    {
      id: "setup-custom-choice",
      activeStep: 0,
      target: "[data-tour='setup-custom-choice']",
      title: {
        key: "tour_wz_custom_title",
        fallback: "2. Custom Build (Advanced Pro)",
      },
      description: {
        key: "tour_wz_custom_desc",
        fallback:
          "Already know your exact brands (CP Plus, Hikvision, Dahua) and specifications? Custom Build lets you directly customize every camera, brand, and storage drive in our open catalog.",
      },
      actionPrompt: {
        key: "tour_wz_custom_action",
        fallback: "Tap Custom Build if you prefer picking your own hardware.",
      },
      nextLabel: {
        key: "tour_common_done",
        fallback: "Got It",
      },
    },

    // Step 1: Installation Types
    {
      id: "installation-type",
      activeStep: 1,
      target: "[data-tour='installation-type']",
      title: {
        key: "tour_wz_type_title",
        fallback: "1. Completely New Wired System",
      },
      description: {
        key: "tour_wz_type_desc",
        fallback:
          "Wired (HD/IP) runs heavy-duty cables for 24x7 continuous recording with DVR/NVR hard disk storage. Signals never drop, and outdoor cameras are powered reliably.",
      },
      actionPrompt: {
        key: "tour_wz_type_action",
        fallback: "Select Wired Setup for top reliability and 15 to 60 days video recording.",
      },
      nextLabel: {
        key: "tour_common_next_wireless",
        fallback: "Next: Wireless Wi-Fi",
      },
    },
    {
      id: "installation-type-wireless",
      activeStep: 1,
      target: "[data-tour='installation-type-wireless']",
      title: {
        key: "tour_wz_type_wf_title",
        fallback: "2. Smart Wireless Wi-Fi Cameras",
      },
      description: {
        key: "tour_wz_type_wf_desc",
        fallback:
          "Zero video cabling required. Flexible placement for living rooms, shops, and gates with 360° Pan-Tilt, 2-way talk audio, and MicroSD card recording.",
      },
      actionPrompt: {
        key: "tour_wz_type_wf_action",
        fallback: "Select Smart Wireless if you want wire-free placement and mobile app view.",
      },
      nextLabel: {
        key: "tour_common_next_4g",
        fallback: "Next: 4G SIM / Solar",
      },
      optional: true,
    },
    {
      id: "installation-type-4g",
      activeStep: 1,
      target: "[data-tour='installation-type-4g']",
      title: {
        key: "tour_wz_type_4g_title",
        fallback: "3. 4G SIM / Solar Standalone Cameras",
      },
      description: {
        key: "tour_wz_type_4g_desc",
        fallback:
          "Built-in 4G SIM slot and optional solar battery power. Designed for farmhouses, empty plots, boundary walls, and remote sites where broadband internet does not exist.",
      },
      actionPrompt: {
        key: "tour_wz_type_4g_action",
        fallback: "Select 4G SIM if your site has no Wi-Fi or broadband connection.",
      },
      nextLabel: {
        key: "tour_common_next_addon",
        fallback: "Next: Existing Upgrade",
      },
      optional: true,
    },
    {
      id: "installation-type-addon",
      activeStep: 1,
      target: "[data-tour='installation-type-addon']",
      title: {
        key: "tour_wz_type_addon_title",
        fallback: "4. Add to Existing System (Upgrade)",
      },
      description: {
        key: "tour_wz_type_addon_desc",
        fallback:
          "Already have a CCTV system? Expand with new cameras or replace faulty ones. Our quotation engine checks your recorder channel capacity and cabling compatibility.",
      },
      actionPrompt: {
        key: "tour_wz_type_addon_action",
        fallback: "Select Existing Upgrade if you already have a DVR/NVR installed.",
      },
      nextLabel: {
        key: "tour_common_done",
        fallback: "Got It",
      },
      optional: true,
    },

    // Step 2: Camera Counts & Hybrid Options
    {
      id: "outdoor-cameras",
      activeStep: 2,
      target: "[data-tour='outdoor-cameras']",
      title: {
        key: "tour_wz_out_title",
        fallback: "1. Outdoor Weatherproof Bullets",
      },
      description: {
        key: "tour_wz_out_desc",
        fallback:
          "Outdoor bullet cameras feature IP67 weatherproof metal/ABS housings to withstand heavy rain, direct sunlight, and dust.",
      },
      actionPrompt: {
        key: "tour_wz_out_action",
        fallback: "Use '+' or '-' to count your boundary walls, gates, and parking areas.",
      },
      nextLabel: {
        key: "tour_common_next_indoor",
        fallback: "Next: Indoor Cameras",
      },
    },
    {
      id: "indoor-cameras",
      activeStep: 2,
      target: "[data-tour='indoor-cameras']",
      title: {
        key: "tour_wz_in_title",
        fallback: "2. Indoor Compact Domes",
      },
      description: {
        key: "tour_wz_in_desc",
        fallback:
          "Indoor dome cameras mount flush on ceilings for sleek aesthetics in living rooms, bedrooms, offices, and billing counters.",
      },
      actionPrompt: {
        key: "tour_wz_in_action",
        fallback: "Adjust the count for your rooms and internal coverage areas.",
      },
      nextLabel: {
        key: "tour_common_next_hybrid",
        fallback: "Next: Hybrid Wireless",
      },
    },
    {
      id: "hybrid-wireless-option",
      activeStep: 2,
      target: "[data-tour='hybrid-wireless-option']",
      title: {
        key: "tour_wz_hyb_title",
        fallback: "3. Smart Wireless Add-ons (Hybrid Setup)",
      },
      description: {
        key: "tour_wz_hyb_desc",
        fallback:
          "Need cameras at remote gates, terraces, or farm corners without running long cables? You can add wireless Wi-Fi or 4G SIM cameras to create a versatile hybrid setup.",
      },
      actionPrompt: {
        key: "tour_wz_hyb_action",
        fallback: "Tap 'Add' to include wireless cameras alongside wired cameras, or tap Next.",
      },
      nextLabel: {
        key: "tour_common_next_timeline",
        fallback: "Next: Work Timeline",
      },
      optional: true,
    },
    {
      id: "wizard-timeline-urgency",
      activeStep: 2,
      target: "[data-tour='wizard-timeline-urgency']",
      title: {
        key: "tour_wz_tl_title",
        fallback: "4. When Do You Want Work Done?",
      },
      description: {
        key: "tour_wz_tl_desc",
        fallback:
          "Select your preferred timeline: ASAP (1-2 days priority survey), Within a Week, or This Month. Helps us reserve certified technician slots in your area.",
      },
      actionPrompt: {
        key: "tour_wz_tl_action",
        fallback: "Pick your installation timeframe.",
      },
      nextLabel: {
        key: "tour_common_done",
        fallback: "Got It",
      },
      optional: true,
    },

    // Step 3: Storage Retention & Smart AI Recording
    {
      id: "wizard-storage-days",
      activeStep: 3,
      target: "[data-tour='wizard-storage-days']",
      title: {
        key: "tour_wz_storage_title",
        fallback: "1. Surveillance Recording Days",
      },
      description: {
        key: "tour_wz_storage_desc",
        fallback:
          "Choose how many days of continuous recording you need (7, 15, 30, or 60 days). We pair authentic surveillance drives (WD Purple / Seagate SkyHawk) engineered for continuous video write.",
      },
      actionPrompt: {
        key: "tour_wz_storage_action",
        fallback: "Pick your desired recording retention.",
      },
      nextLabel: {
        key: "tour_common_next_ai",
        fallback: "Next: Smart AI Recording",
      },
      optional: true,
    },
    {
      id: "wizard-storage-smart-ai",
      activeStep: 3,
      target: "[data-tour='wizard-storage-smart-ai']",
      title: {
        key: "tour_wz_ai_title",
        fallback: "2. Smart AI Motion Recording (Best Value)",
      },
      description: {
        key: "tour_wz_ai_desc",
        fallback:
          "Phone live view is always 24/7 active! AI smart recording captures video whenever humans, vehicles, or movement occur—zero events missed, saving ₹2,000+ on hard disk costs.",
      },
      actionPrompt: {
        key: "tour_wz_ai_action",
        fallback: "Smart AI recording is active by default for maximum storage savings.",
      },
      nextLabel: {
        key: "tour_common_done",
        fallback: "Got It",
      },
      optional: true,
    },

    // Step 4: Site & Mounting Conditions
    {
      id: "site-conditions",
      activeStep: 4,
      target: "[data-tour='site-conditions']",
      title: {
        key: "tour_wz_site_title",
        fallback: "1. Approximate Mounting Height",
      },
      description: {
        key: "tour_wz_site_desc",
        fallback:
          "Specifying your ceiling or pole height (Standard <10ft, High 10-15ft, Very High 15ft+) ensures technicians bring appropriate ladders and mounting brackets.",
      },
      actionPrompt: {
        key: "tour_wz_site_action",
        fallback: "Select the typical camera mounting height.",
      },
      nextLabel: {
        key: "tour_common_next_surface",
        fallback: "Next: Surface Type",
      },
      optional: true,
    },
    {
      id: "site-surface-conditions",
      activeStep: 4,
      target: "[data-tour='site-surface-conditions']",
      title: {
        key: "tour_wz_surf_title",
        fallback: "2. Mounting Surface Type",
      },
      description: {
        key: "tour_wz_surf_desc",
        fallback:
          "Select whether cameras will be installed on Concrete / Brick Wall or False Ceiling so technicians carry suitable anchors and drill bits.",
      },
      actionPrompt: {
        key: "tour_wz_surf_action",
        fallback: "Select your wall or ceiling surface type.",
      },
      nextLabel: {
        key: "tour_common_next_cabling",
        fallback: "Next: In-Wall Cabling",
      },
      optional: true,
    },
    {
      id: "site-cabling-conditions",
      activeStep: 4,
      target: "[data-tour='site-cabling-conditions']",
      title: {
        key: "tour_wz_cbl_title",
        fallback: "3. In-Wall Pre-Wiring vs New Cabling",
      },
      description: {
        key: "tour_wz_cbl_desc",
        fallback:
          "If your premises is already pre-wired inside the walls, choose 'Pre-Wired Site' for fitting-only labor discounts. Otherwise, choose 'Need New Cabling' for complete cabling.",
      },
      actionPrompt: {
        key: "tour_wz_cbl_action",
        fallback: "Choose whether new cabling is required or cables are already routed.",
      },
      nextLabel: {
        key: "tour_common_done",
        fallback: "Got It",
      },
      optional: true,
    },

    // Step 5: Mobile App & Internet Connection
    {
      id: "wizard-remote-viewing",
      activeStep: 5,
      target: "[data-tour='wizard-remote-viewing']",
      title: {
        key: "tour_wz_app_title",
        fallback: "1. Free Lifetime Mobile App",
      },
      description: {
        key: "tour_wz_app_desc",
        fallback:
          "All packages include lifetime free mobile app setup for Android and iOS with multi-phone access for your family or staff.",
      },
      actionPrompt: {
        key: "tour_wz_app_action",
        fallback: "Review remote phone viewing features.",
      },
      nextLabel: {
        key: "tour_common_next_internet",
        fallback: "Next: Internet Connection",
      },
      optional: true,
    },
    {
      id: "wizard-internet-connection",
      activeStep: 5,
      target: "[data-tour='wizard-internet-connection']",
      title: {
        key: "tour_wz_net_title",
        fallback: "2. Internet Connection at Site",
      },
      description: {
        key: "tour_wz_net_desc",
        fallback:
          "Select 'Have Wi-Fi Router' to connect your DVR/NVR online, 'Add 4G SIM Router' if you have no broadband, or 'Offline / TV Only' for local TV recording without internet.",
      },
      actionPrompt: {
        key: "tour_wz_net_action",
        fallback: "Choose how your system connects to the internet.",
      },
      nextLabel: {
        key: "tour_common_done",
        fallback: "Got It",
      },
      optional: true,
    },

    // Step 6: Instant All-Inclusive Quote
    {
      id: "generate-quote",
      activeStep: 6,
      target: "[data-tour='generate-quote']",
      title: {
        key: "tour_wz_quote_title",
        fallback: "Instant All-Inclusive Quote",
      },
      description: {
        key: "tour_wz_quote_desc",
        fallback:
          "Every quotation is 100% GST-paid (18% inclusive standard) with installation included. You will see authentic Brand & Resolution packages instantly.",
      },
      actionPrompt: {
        key: "tour_wz_quote_action",
        fallback: "Tap to unlock your instant quotation packages.",
      },
      nextLabel: {
        key: "tour_common_viewQuote",
        fallback: "View Quotes",
      },
      optional: true,
    },
  ],
};
