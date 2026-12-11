import { inferBrandFromName } from "@/lib/brand-utils";
import type { SpecKnowledgeEntry } from "./spec-brain";

export function guessCategory(title: string): string {
    const t = title.toLowerCase();
    // CCTV Camera — HD, IP, Wireless (4G, WiFi, Solar)
    if (t.includes('camera') || t.includes('bullet') || t.includes('dome') || t.includes('ptz') || t.includes('turret') || t.includes('fisheye')) return 'cctv_camera';
    // Recorder — DVR, NVR, XVR
    if (t.includes('dvr') || t.includes('nvr') || t.includes('xvr') || t.includes('recorder')) return 'recorder';
    // Storage — Hard Disk, SSD, SD/Micro SD Card
    if (t.includes('hdd') || t.includes('hard d') || t.includes('ssd') || t.includes('tb ') || t.includes('seagate') || t.includes('wd ') || t.includes('micro sd') || t.includes('sd card') || t.includes('memory card')) return 'storage';
    // Connector — BNC, DC, RJ45
    if (t.includes('bnc') || t.includes('dc ') || t.includes('rj45') || t.includes('connector') || t.includes('jack') || t.includes('dc pin') || t.includes('dc female') || t.includes('dc male')) return 'connector';
    // HDMI Cable — must check before generic cable
    if (t.includes('hdmi')) return 'hdmi_cable';
    // Cable — 3+1 Coaxial, CAT6
    if (t.includes('cable') || t.includes('cat6') || t.includes('cat5') || t.includes('wire') || t.includes('coaxial') || t.includes('3+1') || t.includes('bundle') || t.includes('roll')) return 'cable';
    // Power Device — CCTV SMPS, Power Supply, PoE Switch, Adapter
    if (t.includes('smps') || t.includes('power supply') || t.includes('adapter') || t.includes('adaptor') || t.includes('poe switch') || t.includes('poe injector')) return 'power_device';
    // Rack — for Recorders, PoE Switch
    if (t.includes('rack') || t.includes('cabinet') || t.includes(' u ') || t.includes('server rack')) return 'rack';
    // Display Screen — LCD, LED, TV
    if (t.includes('monitor') || t.includes('display') || t.includes('screen') || t.includes('tv ') || t.includes('led tv') || t.includes('lcd')) return 'display';
    // Network — Switch, P2P, Range Extender, Access Point, Router
    if (t.includes('switch') || t.includes('router') || t.includes('media converter') || t.includes('wifi') || t.includes('access point') || t.includes('range extender') || t.includes('p2p')) return 'network';
    // Camera Mount — PVC Box, CCTV Stand
    if (t.includes('mount') || t.includes('bracket') || t.includes('pvc box') || t.includes('junction box') || t.includes('stand') || t.includes('cctv stand')) return 'camera_mount';
    // Accessories
    if (t.includes('accessory') || t.includes('accessories') || t.includes('mouse') || t.includes('keyboard') || t.includes('mousepad') || t.includes('screw') || t.includes('tape')) return 'accessories';
    return 'others';
}

export function guessBrand(title: string, extraRegisteredBrands?: string[]): string | null {
    const canonical = inferBrandFromName(title);
    if (canonical) return canonical;

    const t = title.toLowerCase();
    if (extraRegisteredBrands && extraRegisteredBrands.length > 0) {
        for (const brand of extraRegisteredBrands) {
            const b = brand.trim();
            if (b.length >= 2 && t.includes(b.toLowerCase())) {
                return b;
            }
        }
    }
    return null;
}

export function guessTechnologies(
    title: string,
    learnedKnowledge?: SpecKnowledgeEntry[],
    category?: string
): string[] {
    const t = title.toLowerCase();
    const tech = [];
    if (/\bip\b|network/i.test(t)) tech.push('IP');
    if (/\bhd\b|analog|tvi|cvi|ahd|turbo hd/i.test(t)) tech.push('HD');
    if (/colorvu|full[\s-]?color|night[\s-]?color/i.test(t)) tech.push('ColorVu');
    if (/two-way|2-way|two way|talkback/i.test(t)) {
        tech.push('Two-Way Audio');
    } else if (/audio|\bmic\b|built-in/i.test(t)) {
        tech.push('Audio');
    }
    if (/ptz|pan tilt zoom/i.test(t)) {
        tech.push('PTZ');
    } else if (/\bpt\b|pan[\s&-]*tilt/i.test(t)) {
        tech.push('PT');
    }
    if (/dome/i.test(t)) tech.push('Dome');
    if (/bullet/i.test(t)) tech.push('Bullet');
    if (/indoor/i.test(t)) tech.push('Indoor');
    if (/outdoor/i.test(t)) tech.push('Outdoor');
    if (/sd card|microsd/i.test(t)) tech.push('SD Card Slot');
    if (/hybrid|tribrid|xvr/i.test(t)) tech.push('Hybrid');
    if (/dual light|smart light|hybrid light/i.test(t)) tech.push('Dual Light');
    if (/starlight/i.test(t)) tech.push('Starlight');
    if (/wdr|wide dynamic/i.test(t)) tech.push('WDR');
    if (/wifi|wi-fi|wireless/i.test(t)) tech.push('WiFi');
    if (/\b4g\b|\blte\b/i.test(t)) tech.push('4G');
    if (/\bpoe\b/i.test(t)) tech.push('PoE');

    // Extract power specs
    const voltsMatch = title.match(/\b(\d+(?:\.\d+)?)\s*v\b/i);
    if (voltsMatch) tech.push(`${voltsMatch[1]}V`);
    
    const ampsMatch = title.match(/\b(\d+(?:\.\d+)?)\s*a\b/i);
    if (ampsMatch) tech.push(`${ampsMatch[1]}A`);

    const wattsMatch = title.match(/\b(\d+(?:\.\d+)?)\s*w\b/i);
    if (wattsMatch) tech.push(`${wattsMatch[1]}W`);

    // Resolution fallbacks in technologies
    if (t.includes('1080p') || t.includes('2mp') || t.includes('2.4mp')) tech.push('2MP');
    if (t.includes('3mp')) tech.push('3MP');
    if (t.includes('4mp')) tech.push('4MP');
    if (t.includes('5mp')) tech.push('5MP');
    if (t.includes('8mp') || t.includes('4k')) tech.push('8MP');

    // Apply System Brain learned specifications (₹0 cost keyword/alias matching)
    if (Array.isArray(learnedKnowledge) && learnedKnowledge.length > 0) {
        const catLower = (category || "").trim().toLowerCase();
        for (const entry of learnedKnowledge) {
            if (!entry.spec_name) continue;
            if (Array.isArray(entry.where_used) && !entry.where_used.includes("auto_detect")) continue;
            if (
                catLower &&
                catLower !== "unidentified" &&
                catLower !== "others" &&
                Array.isArray(entry.categories) &&
                entry.categories.length > 0 &&
                !entry.categories.includes("all") &&
                !entry.categories.some((c) => c.toLowerCase() === catLower)
            ) {
                continue;
            }
            const candidates = Array.from(
                new Set([entry.spec_name.toLowerCase(), ...(entry.aliases || [])].map((a) => a.trim().toLowerCase()).filter(Boolean))
            );
            const matched = candidates.some((alias) => {
                const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                if (alias.length <= 3) {
                    return new RegExp(`\\b${escaped}\\b`, "i").test(t);
                }
                return t.includes(alias);
            });
            if (matched) {
                tech.push(entry.spec_name);
            }
        }
    }

    return Array.from(new Set(tech));
}

export function guessResolution(title: string): number | null {
    const t = title.toLowerCase();
    if (t.includes('2.4mp')) return 2.4;
    const match = t.match(/(\d+(?:\.\d+)?)\s*mp/);
    if (match) return parseFloat(match[1]);
    if (t.includes('1080p')) return 2;
    if (t.includes('4k')) return 8;
    return null;
}

export function guessChannels(title: string): number | null {
    const t = title.toLowerCase();
    const match = t.match(/(\d+)\s*(?:ch|channel|port)/);
    return match ? parseInt(match[1]) : null;
}

export function guessRackUHeight(title: string): number | null {
    const t = title.toLowerCase();
    const match = t.match(/(\d+)\s*u\b/);
    return match ? parseInt(match[1]) : null;
}

export function guessCableLength(title: string): number | null {
    const t = title.toLowerCase();
    const match = t.match(/(\d+)\s*(?:m|meter|meters)\b/);
    return match ? parseInt(match[1]) : null;
}

export function guessVoltage(title: string): number | null {
    const match = title.match(/\b(\d+(?:\.\d+)?)\s*v\b/i);
    return match ? parseFloat(match[1]) : null;
}

export function guessAmperage(title: string): number | null {
    const match = title.match(/\b(\d+(?:\.\d+)?)\s*a\b/i);
    return match ? parseFloat(match[1]) : null;
}

export function guessWattage(title: string): number | null {
    const match = title.match(/\b(\d+(?:\.\d+)?)\s*w\b/i);
    return match ? parseFloat(match[1]) : null;
}
