"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { 
  Sparkles, 
  CreditCard, 
  Check, 
  ArrowRight, 
  Building2, 
  Store, 
  Home as HomeIcon,
  ShieldCheck,
  MessageCircle,
  Zap,
  ChevronDown,
} from "lucide-react";
import { motion } from "framer-motion";
import type { DynamicPackageMap } from "@/lib/dynamic-package-pricing";
import { useTranslation } from "@/hooks/useTranslation";

interface BrandReference {
  name: string;
  tag: string;
  tagColor: string;
  resolution: string;
  emiRef: string;
  startingRef: string;
  priceFormatted?: string;
  emiShort?: string;
  desc: string;
  features: string[];
  recommended?: boolean;
}

// Derived strictly from TEAM CCTV Price Engine & Master Catalog Lowest Variations
// Clean baseline setup without storage jargon - focusing on Camera Qty, Recorder Channels, Cabling & Fitting
const VARIATION_REFERENCES: Record<"home" | "shop" | "office", Record<number, Record<"cpplus" | "hik" | "prama", BrandReference>>> = {
  home: {
    2: {
      cpplus: {
        name: "CP PLUS Smart Setup",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹712 / mo*",
        startingRef: "From ~₹11,499*",
        desc: "Reliable security for entry gates, porch, or living room with night vision.",
        features: ["2x Weatherproof Night-Vision Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      },
      hik: {
        name: "HIKVISION Ultra HD",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹867 / mo*",
        startingRef: "From ~₹13,999*",
        desc: "High clarity coverage for vehicle number plates and visitor face capture.",
        features: ["2x Ultra-Clarity Smart IR Cameras", "4-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"],
        recommended: true
      },
      prama: {
        name: "PRAMA ColorPro",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹929 / mo*",
        startingRef: "From ~₹14,999*",
        desc: "Vivid color imaging even in pitch-black night conditions. BIS-certified.",
        features: ["2x Full-Color Night Vision Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      }
    },
    4: {
      cpplus: {
        name: "CP PLUS Complete Setup",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹1,114 / mo*",
        startingRef: "From ~₹17,999*",
        desc: "360° coverage for front gate, backyard, staircase, and driveway.",
        features: ["4x Weatherproof Night-Vision Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      },
      hik: {
        name: "HIKVISION Ultra HD",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹1,300 / mo*",
        startingRef: "From ~₹20,999*",
        desc: "Crystal-clear recognition with smart motion alerts direct to your smartphone.",
        features: ["4x Ultra-Clarity Smart IR / Audio Cams", "4-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"],
        recommended: true
      },
      prama: {
        name: "PRAMA ColorPro",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹1,424 / mo*",
        startingRef: "From ~₹22,999*",
        desc: "Full vivid color recording 24/7 with domestic BIS compliance.",
        features: ["4x True-Color Night Vision Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      }
    },
    8: {
      cpplus: {
        name: "CP PLUS Full Perimeter",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹1,981 / mo*",
        startingRef: "From ~₹31,999*",
        desc: "Complete boundary surveillance for large independent villas and duplexes.",
        features: ["8x Weatherproof Night-Vision Cameras", "8-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      },
      hik: {
        name: "HIKVISION 8-Cam Ultra HD",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹2,291 / mo*",
        startingRef: "From ~₹36,999*",
        desc: "Comprehensive 8-point smart surveillance with audio & night clarity.",
        features: ["8x High Clarity Smart IR Cameras", "8-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"],
        recommended: true
      },
      prama: {
        name: "PRAMA 8-Cam Color Night",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹2,477 / mo*",
        startingRef: "From ~₹39,999*",
        desc: "Zero dark spots. Daytime color clarity preserved even under pitch black.",
        features: ["8x True-Color 24/7 Night Cameras", "8-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      }
    },
    16: {
      cpplus: {
        name: "CP PLUS 16-Cam Setup",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹3,901 / mo*",
        startingRef: "From ~₹62,999*",
        desc: "Multi-story building coverage with centralized multi-channel DVR monitoring.",
        features: ["16x Night-Vision Weatherproof Cams", "16-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      },
      hik: {
        name: "HIKVISION 16-Cam Ultra HD",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹4,458 / mo*",
        startingRef: "From ~₹71,999*",
        desc: "Industrial-grade security network with remote multi-device streaming.",
        features: ["16x High Clarity Smart IR Cameras", "16-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"],
        recommended: true
      },
      prama: {
        name: "PRAMA 16-Cam Color Night",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹4,953 / mo*",
        startingRef: "From ~₹79,999*",
        desc: "Full complex color surveillance designed for commercial residential campus.",
        features: ["16x Full-Color Night Cameras", "16-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Complete Fitting & Mobile Live App"]
      }
    }
  },
  shop: {
    2: {
      cpplus: {
        name: "CP PLUS Retail Setup",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹743 / mo*",
        startingRef: "From ~₹11,999*",
        desc: "Billing counter and entrance monitoring with audio support.",
        features: ["2x Compact High-Resolution Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      },
      hik: {
        name: "HIKVISION Counter Ultra HD",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹898 / mo*",
        startingRef: "From ~₹14,499*",
        desc: "Sharp currency denomination and customer transaction verification.",
        features: ["2x High Clarity Cameras with Built-in Mic", "4-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"],
        recommended: true
      },
      prama: {
        name: "PRAMA Retail Eye",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹960 / mo*",
        startingRef: "From ~₹15,499*",
        desc: "Color recording even with store shutter pulled down at night.",
        features: ["2x True-Color 24/7 Night Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      }
    },
    4: {
      cpplus: {
        name: "CP PLUS Retail Quad",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹1,145 / mo*",
        startingRef: "From ~₹18,499*",
        desc: "Billing desk, product aisles, stockroom, and store front.",
        features: ["4x Store Surveillance Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      },
      hik: {
        name: "HIKVISION 4-Cam Ultra HD",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹1,362 / mo*",
        startingRef: "From ~₹21,999*",
        desc: "Complete shop coverage with sharp cash tracking and audio recording.",
        features: ["4x Ultra-Clarity Audio Cameras", "4-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"],
        recommended: true
      },
      prama: {
        name: "PRAMA Retail Quad Color",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹1,486 / mo*",
        startingRef: "From ~₹23,999*",
        desc: "24/7 Color footage ensuring store safety after closing hours.",
        features: ["4x True-Color Night Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      }
    },
    8: {
      cpplus: {
        name: "CP PLUS Showroom Setup",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹2,043 / mo*",
        startingRef: "From ~₹32,999*",
        desc: "Extensive multi-aisle and warehouse retail establishment coverage.",
        features: ["8x Showroom Grade Cameras", "8-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      },
      hik: {
        name: "HIKVISION Showroom Ultra",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹2,353 / mo*",
        startingRef: "From ~₹37,999*",
        desc: "High clarity coverage across showroom floor, cash counters, and stock gates.",
        features: ["8x Ultra Clarity Audio Cameras", "8-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"],
        recommended: true
      },
      prama: {
        name: "PRAMA Showroom Color",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹2,600 / mo*",
        startingRef: "From ~₹41,999*",
        desc: "Night-time color surveillance with high deterrence against break-ins.",
        features: ["8x Full-Color Night Cameras", "8-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      }
    },
    16: {
      cpplus: {
        name: "CP PLUS Mall / Supermarket",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹4,024 / mo*",
        startingRef: "From ~₹64,999*",
        desc: "Comprehensive supermarket coverage with central monitoring station view.",
        features: ["16x Dome & Bullet Cameras", "16-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      },
      hik: {
        name: "HIKVISION Mall / Supermarket",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹4,582 / mo*",
        startingRef: "From ~₹73,999*",
        desc: "High-density retail surveillance with facial clarity across checkouts.",
        features: ["16x High Clarity Audio Cameras", "16-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"],
        recommended: true
      },
      prama: {
        name: "PRAMA Supermarket Color",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹5,077 / mo*",
        startingRef: "From ~₹81,999*",
        desc: "Vivid color night recording across extensive retail premises.",
        features: ["16x True Color Night Cameras", "16-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile Live View on Store Phone"]
      }
    }
  },
  office: {
    2: {
      cpplus: {
        name: "CP PLUS Office Base",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹774 / mo*",
        startingRef: "From ~₹12,499*",
        desc: "Reception lobby and server room surveillance with mobile live access.",
        features: ["2x Indoor Ceiling Dome Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      },
      hik: {
        name: "HIKVISION Office Clarity",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹929 / mo*",
        startingRef: "From ~₹14,999*",
        desc: "Staff desk & reception monitoring with integrated audio capture.",
        features: ["2x High Clarity Audio Cameras", "4-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"],
        recommended: true
      },
      prama: {
        name: "PRAMA Office Guard",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹991 / mo*",
        startingRef: "From ~₹15,999*",
        desc: "Continuous color night visibility for office premises after hours.",
        features: ["2x True Color Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      }
    },
    4: {
      cpplus: {
        name: "CP PLUS Office Quad",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹1,176 / mo*",
        startingRef: "From ~₹18,999*",
        desc: "Covers reception, workstation bay, accounts cabin, and entry door.",
        features: ["4x Office Grade Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      },
      hik: {
        name: "HIKVISION 4-Cam Office Ultra",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹1,393 / mo*",
        startingRef: "From ~₹22,499*",
        desc: "Executive-grade surveillance with sharp text/screen capture and audio.",
        features: ["4x Ultra-Clarity Audio Domes/Bullets", "4-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"],
        recommended: true
      },
      prama: {
        name: "PRAMA Office Quad Color",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹1,517 / mo*",
        startingRef: "From ~₹24,499*",
        desc: "24/7 color vigilance for office security & employee safety.",
        features: ["4x True-Color Night Cameras", "4-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      }
    },
    8: {
      cpplus: {
        name: "CP PLUS Floor Setup",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹2,105 / mo*",
        startingRef: "From ~₹33,999*",
        desc: "Entire floor coverage: corridors, meeting rooms, pantry, and cabins.",
        features: ["8x Business Surveillance Cameras", "8-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      },
      hik: {
        name: "HIKVISION Corporate 8",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹2,415 / mo*",
        startingRef: "From ~₹38,999*",
        desc: "Corporate security network with dual audio-visual evidence capture.",
        features: ["8x Ultra Clarity Cameras", "8-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"],
        recommended: true
      },
      prama: {
        name: "PRAMA Corporate Color",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹2,662 / mo*",
        startingRef: "From ~₹42,999*",
        desc: "Unmatched night-time color clarity across all commercial zones.",
        features: ["8x Full-Color Night Cameras", "8-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      }
    },
    16: {
      cpplus: {
        name: "CP PLUS Factory / Facility",
        tag: "India's #1 Brand",
        tagColor: "bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300",
        resolution: "2MP Full HD",
        emiRef: "Starting ₹4,086 / mo*",
        startingRef: "From ~₹65,999*",
        desc: "Complete industrial warehouse, gate, loading bay, and factory coverage.",
        features: ["16x Weatherproof Heavy-Duty Cameras", "16-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      },
      hik: {
        name: "HIKVISION Factory / Facility",
        tag: "World #1 Leader",
        tagColor: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300",
        resolution: "3K / 5MP Clarity",
        emiRef: "Starting ₹4,644 / mo*",
        startingRef: "From ~₹74,999*",
        desc: "Industrial network with perimeter vehicle detection & gate logging.",
        features: ["16x High Clarity Smart IR Cameras", "16-Channel Turbo HD DVR", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"],
        recommended: true
      },
      prama: {
        name: "PRAMA Industrial Color",
        tag: "Make In India 🇮🇳",
        tagColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
        resolution: "24/7 Color Night",
        emiRef: "Starting ₹5,201 / mo*",
        startingRef: "From ~₹83,999*",
        desc: "Color night surveillance for industrial yards and perimeter fences.",
        features: ["16x True-Color 24/7 Night Cameras", "16-Channel Smart DVR Unit", "CCTV Cabling (15m Free Labor/Cam)", "Mobile & Desktop Live View"]
      }
    }
  }
};

interface HomeVariationEstimatorProps {
  initialPackages?: DynamicPackageMap;
  isAdsMode?: boolean;
}

export function HomeVariationEstimator({ initialPackages, isAdsMode = false }: HomeVariationEstimatorProps = {}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [propertyType, setPropertyType] = useState<"home" | "shop" | "office">("home");
  const [cameraCount, setCameraCount] = useState<number>(4);
  const [showAllInAds, setShowAllInAds] = useState<boolean>(false);

  const fallbackGroup = VARIATION_REFERENCES[propertyType][cameraCount] || VARIATION_REFERENCES.home[4];
  const dynamicGroup = initialPackages?.[propertyType]?.[cameraCount];

  const localizeFeature = (feat: string): string => {
    if (/Cabling|15m Free/i.test(feat)) return t("est_feat_cabling", feat);
    if (/Mobile & Desktop/i.test(feat)) return t("est_feat_multi_app", feat);
    if (/Store Phone/i.test(feat)) return t("est_feat_store_app", feat);
    if (/Complete Fitting|Mobile Live App/i.test(feat)) return t("est_feat_fitting_app", feat);
    const chMatch = feat.match(/(\d+)-Channel/i);
    if (chMatch) {
      return /Turbo/i.test(feat)
        ? t("est_feat_dvr_turbo", feat, { ch: chMatch[1] })
        : t("est_feat_dvr_smart", feat, { ch: chMatch[1] });
    }
    const cntMatch = feat.match(/^(\d+)x\s/i);
    const cnt = cntMatch ? cntMatch[1] : String(cameraCount);
    if (/Indoor Dome.*Outdoor Bullet/i.test(feat)) return t("est_feat_mixed_hd", feat, { count: cnt });
    if (/Dome|Ceiling/i.test(feat)) {
      if (/Color|Full-Color|True-Color/i.test(feat)) return t("est_feat_dome_prama", feat, { count: cnt });
      if (/3K|Audio|High-Clarity/i.test(feat)) return t("est_feat_dome_hik", feat, { count: cnt });
      return t("est_feat_dome_cp", feat, { count: cnt });
    }
    if (/Color|Full-Color|True-Color/i.test(feat)) return t("est_feat_cam_prama", feat, { count: cnt });
    if (/3K|Smart IR|Ultra-Clarity|Ultra Clarity|High-Clarity|High Clarity/i.test(feat)) return t("est_feat_cam_hik", feat, { count: cnt });
    if (cntMatch || /Camera|Cam/i.test(feat)) return t("est_feat_cam_cp", feat, { count: cnt });
    return feat;
  };

  const getBrandReference = (brandKey: "cpplus" | "hik" | "prama"): BrandReference => {
    const base = fallbackGroup[brandKey];
    const live = dynamicGroup?.[brandKey];
    const priceNum = live ? live.price : (parseInt(base.startingRef.replace(/\D/g, ""), 10) || 17999);
    const emiNum = live ? live.emi : (parseInt(base.emiRef.replace(/\D/g, ""), 10) || 999);
    const rawFeatures = live?.features && live.features.length > 0 ? live.features : base.features;
    const keySuffix = brandKey === "cpplus" ? "cp" : brandKey;

    return {
      ...base,
      name: t(`est_title_${keySuffix}`, t(`est_title_${brandKey}`, base.name, { count: String(cameraCount) }), { count: String(cameraCount) }),
      tag: t(`est_tag_${brandKey}`, base.tag),
      resolution: brandKey === "cpplus" ? t("est_res_2mp", base.resolution) : brandKey === "hik" ? t("est_res_5mp", base.resolution) : t("est_res_color", base.resolution),
      desc: t(`est_desc_${propertyType}_${keySuffix}`, t(`est_desc_${propertyType}_${brandKey}`, base.desc)),
      startingRef: t("est_from_price", base.startingRef, { price: `₹${priceNum.toLocaleString("en-IN")}` }),
      emiRef: t("est_emi_starting", base.emiRef, { emi: emiNum.toLocaleString("en-IN") }),
      priceFormatted: `₹${priceNum.toLocaleString("en-IN")}`,
      emiShort: `₹${emiNum.toLocaleString("en-IN")}/mo`,
      features: rawFeatures.map(localizeFeature),
    };
  };

  const currentGroup = {
    cpplus: getBrandReference("cpplus"),
    hik: getBrandReference("hik"),
    prama: getBrandReference("prama"),
  };

  const handleStartExactQuote = (brandKey?: string) => {
    const brandParam = brandKey ? `&brand=${brandKey}` : "";
    router.push(`/wizard?property=${propertyType}&cameras=${cameraCount}${brandParam}`);
  };

  const orderedCards: Array<{
    key: "cpplus" | "hik" | "prama";
    brandSlug: string;
    data: BrandReference;
    isPopular?: boolean;
  }> = [
    { key: "cpplus", brandSlug: "cpplus", data: currentGroup.cpplus },
    { key: "hik", brandSlug: "hikvision", data: currentGroup.hik, isPopular: true },
    { key: "prama", brandSlug: "prama", data: currentGroup.prama },
  ];

  const propertyLabelMap: Record<"home" | "shop" | "office", string> = {
    home: t("est_prop_home_short", "Home"),
    shop: t("est_prop_shop_short", "Shop"),
    office: t("est_prop_office_short", "Office"),
  };

  const propertySelector = (
    <div className={`grid grid-cols-3 ${isAdsMode ? "gap-2 w-full" : "sm:flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl w-full sm:w-auto border border-slate-200/70 dark:border-zinc-700/60"} text-xs font-semibold`}>
      {(
        [
          { id: "home" as const, Icon: HomeIcon, full: t("est_prop_home_full", "Home / Villa"), short: t("est_prop_home_short", "Home") },
          { id: "shop" as const, Icon: Store, full: t("est_prop_shop_full", "Shop / Retail"), short: t("est_prop_shop_short", "Shop") },
          { id: "office" as const, Icon: Building2, full: t("est_prop_office_full", "Office / Factory"), short: t("est_prop_office_short", "Office") },
        ]
      ).map(({ id, Icon, full, short }) => {
        const active = propertyType === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setPropertyType(id)}
            className={
              isAdsMode
                ? `flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "border-[#2563eb] bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300"
                      : "border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300"
                  }`
                : `flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-white dark:bg-zinc-700 text-blue-700 dark:text-blue-300 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900"
                  }`
            }
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className={isAdsMode ? "" : "hidden xl:inline"}>{isAdsMode ? short : full}</span>
            {!isAdsMode && <span className="xl:hidden">{short}</span>}
          </button>
        );
      })}
    </div>
  );

  const cameraButtonsBar = (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
      {[2, 4, 8, 16].map((count) => {
        const isSelected = cameraCount === count;
        return (
          <button
            key={count}
            type="button"
            onClick={() => setCameraCount(count)}
            className={`h-11 min-h-[44px] px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border cursor-pointer whitespace-nowrap ${
              isSelected
                ? "border-[#2563eb] bg-[#2563eb] text-white"
                : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:border-slate-300"
            }`}
          >
            <span className="whitespace-nowrap">{t("est_n_cameras", "{count} Cameras", { count: String(count) })}</span>
            {count === 4 && (
              <span
                className={`hidden min-[340px]:inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none whitespace-nowrap ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                }`}
              >
                {t("est_4cam_badge", "Popular")}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="w-full max-w-5xl mx-auto bg-white dark:bg-zinc-900 rounded-xl p-3.5 sm:p-6 md:p-7 shadow-xs border border-slate-200 dark:border-zinc-800 text-left relative z-20">
      {isAdsMode ? (
        <div className="space-y-3.5">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mb-1.5">
              {t("ads_step_a_prop", "Step A · Property Type")}
            </div>
            {propertySelector}
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mb-1.5">
              {t("ads_step_b_cam", "Step B · Cameras Needed")}
            </div>
            {cameraButtonsBar}
          </div>

          {/* Focused Single Instant Estimate Box (Stitch Screen 4) */}
          <div className="rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200 dark:border-zinc-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-[#2563eb] dark:text-blue-400">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>{t("ads_instant_label", "Instant Estimate")}</span>
              </span>
              <span className="text-slate-500 dark:text-zinc-400 font-medium">
                {t("ads_for_prefix", "For")} {propertyLabelMap[propertyType]}
              </span>
            </div>

            <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
              {currentGroup.cpplus.name}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-2xl sm:text-3xl font-bold text-[#2563eb] dark:text-blue-400 tabular-nums">
                {currentGroup.cpplus.priceFormatted}
              </span>
              <span className="text-xs sm:text-sm font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                (EMI {currentGroup.cpplus.emiShort})
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4 shrink-0" />
              <span>{t("ads_incl_fit_wire", "Full Wire, 18% GST & App Fitting Included")}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleStartExactQuote()}
              className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{t("ads_unlock_btn", "Unlock Full Brand Comparison")}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <a
              href="/wa/HOME"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#008069] hover:bg-[#006e5a] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{t("ads_wa_send_btn", "Send This Estimate to WhatsApp")}</span>
            </a>
          </div>

          <div className="text-center pt-0.5">
            <button
              type="button"
              onClick={() => setShowAllInAds((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <span>{showAllInAds ? t("ads_hide_brands", "Hide brand breakdown") : t("ads_show_brands", "Compare CP Plus, Hikvision & Prama prices right here")}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllInAds ? "rotate-180" : ""}`} />
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Header bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 sm:pb-5 border-b border-slate-100 dark:border-zinc-800">
            <div>
              <div className="hidden sm:flex text-xs font-semibold text-blue-600 dark:text-blue-400 items-center gap-1.5 mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t("est_badge")}</span>
              </div>
              <h2 className="text-base sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {t("est_title")}
              </h2>
              <p className="hidden sm:block text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1 font-medium">
                {t("est_subtitle")}
              </p>
            </div>

            {propertySelector}
          </div>

          {/* Camera Count Bar */}
          <div className="py-3 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 w-full">
            <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 sm:mr-1">
              {t("est_req_cameras")}
            </span>
            {cameraButtonsBar}
          </div>
        </>
      )}

      {/* 3 Brand Comparison Cards Grid (Always shown in Normal mode; expandable in Ads mode) */}
      {(!isAdsMode || showAllInAds) && (
        <div className={`grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-5 ${isAdsMode ? "mt-4 pt-4 border-t border-slate-100 dark:border-zinc-800" : "pt-1 sm:pt-2"}`}>
          {orderedCards.map(({ key, brandSlug, data, isPopular }) => (
            <motion.div
              key={key}
              layout
              className={`rounded-xl p-3.5 sm:p-5 bg-white dark:bg-zinc-900 flex flex-col justify-between transition-colors relative group ${
                isPopular
                  ? "border-2 border-[#2563eb] mt-2.5 md:mt-0"
                  : "border border-slate-200 dark:border-zinc-800 hover:border-blue-500"
              }`}
            >
              {isPopular && (
                <div className="absolute -top-3 left-3.5">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#2563eb] text-white text-[11px] font-semibold whitespace-nowrap">
                    {t("est_hik_top_badge")}
                  </span>
                </div>
              )}

              {/* Mobile Compact Horizontal Price Card Layout (Stitch Screen 1) */}
              <div className="md:hidden">
                <div className={`flex items-start justify-between gap-3 ${isPopular ? "mt-1" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${data.tagColor}`}>
                        {data.tag}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        {data.resolution}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {data.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                      {data.features[1]} · {data.features[2]}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                      {data.priceFormatted}
                    </div>
                    <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                      {t("gst_incl_short", "Incl. 18% GST")}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-zinc-800">
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    EMI {data.emiShort}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStartExactQuote(brandSlug)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-lg font-semibold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isPopular
                        ? "bg-[#2563eb] hover:bg-[#1d4ed8] text-white"
                        : "bg-slate-900 dark:bg-zinc-700 hover:bg-[#2563eb] text-white"
                    }`}
                  >
                    <span>{t("est_cta_short", "Get Exact Quote")}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Tablet/Desktop Card Layout (Stitch Screen 2) */}
              <div className="hidden md:flex md:flex-col md:justify-between md:h-full">
                <div>
                  <div className={`flex items-center justify-between gap-2 mb-3 ${isPopular ? "mt-1" : ""}`}>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${data.tagColor}`}>
                      {data.tag}
                    </span>
                    <span className={`text-xs font-semibold text-right ${isPopular ? "text-[#2563eb] dark:text-blue-400" : "text-slate-500 dark:text-zinc-400"}`}>
                      {data.resolution}
                    </span>
                  </div>

                  <h3 className="text-base lg:text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
                    {data.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1.5 mb-4 leading-relaxed">
                    {data.desc}
                  </p>

                  {/* Price Benchmark Box */}
                  <div className={`p-3.5 rounded-lg border mb-4 ${
                    isPopular
                      ? "bg-blue-50/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/60"
                      : "bg-slate-50 dark:bg-zinc-950/60 border-slate-200 dark:border-zinc-800"
                  }`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xl lg:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {data.priceFormatted}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 text-right">
                        {t("gst_incl_short", "Incl. 18% GST")}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 mt-1">
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      <span>{data.emiRef}</span>
                    </div>
                  </div>

                  {/* Feature Bullets */}
                  <ul className="text-xs text-slate-700 dark:text-zinc-300 space-y-2 mb-5">
                    {data.features.map((feat, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <Check className={`w-4 h-4 shrink-0 ${isPopular ? "text-[#2563eb] dark:text-blue-400" : "text-emerald-600 dark:text-emerald-400"}`} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleStartExactQuote(brandSlug)}
                  className={`w-full min-h-[44px] py-2.5 px-4 rounded-lg font-semibold text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-center ${
                    isPopular
                      ? "bg-[#2563eb] hover:bg-[#1d4ed8] text-white"
                      : "bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 hover:border-[#2563eb] hover:text-[#2563eb] dark:hover:text-blue-400 text-slate-900 dark:text-white"
                  }`}
                >
                  <span>{t("est_cta_short", "Get Exact Quote")}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Trust & Guarantee Strip below cards */}
      {!isAdsMode && (
        <div className="mt-4 sm:mt-6 pt-4 border-t border-slate-100 dark:border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-600 dark:text-zinc-400">
          <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-zinc-300 text-center sm:text-left">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{t("est_trust_strip")}</span>
          </div>
          <button
            type="button"
            onClick={() => handleStartExactQuote()}
            className="text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer min-h-[36px] shrink-0"
          >
            <span>{t("est_calc_exact")}</span>
          </button>
        </div>
      )}

    </div>
  );
}
