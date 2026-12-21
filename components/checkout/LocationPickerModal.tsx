"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { 
  MapPin, 
  Navigation, 
  Crosshair, 
  CheckCircle2, 
  X, 
  ExternalLink, 
  Loader2, 
  Compass, 
  ShieldCheck,
  AlertCircle
} from "lucide-react";
import { getPincodeCoordinates, resolvePincodeFromCoordinates, Coordinates } from "@/lib/geo-utils";

const UnifiedMap = dynamic(() => import("../maps/UnifiedMap"), { ssr: false });
import { getVerifiedQuadrants } from "@/lib/geo/jaipurQuadrants";
import { calculateRoadDistanceKm } from "@/lib/routing/optimizer";
import {
  loadSinglePincodeBoundary,
  isPointInBoundaryRings,
  type PincodeBoundaryShape,
} from "@/lib/geo/boundary-client";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";

export interface LocationMeta {
  pincode?: string;
  locality?: string;
  formattedAddress?: string;
  hub_id?: string;
  hub_name?: string;
  coord_source?: "gps_gate";
}

interface LocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (coords: Coordinates, googleMapsLink: string, meta?: LocationMeta) => void;
  initialPincode?: string;
  initialCoords?: Coordinates;
  addressContext?: string;
}

const DEFAULT_COORDS: Coordinates = { lat: 26.9124, lng: 75.7873 }; // Jaipur Center

export function LocationPickerModal({
  isOpen,
  onClose,
  onConfirm,
  initialPincode = "",
  initialCoords,
  addressContext = ""
}: LocationPickerModalProps) {
  const { t, locale } = useTranslation();
  const [coords, setCoords] = useState<Coordinates>(() => {
    if (initialCoords && initialCoords.lat && initialCoords.lng) {
      return initialCoords;
    }
    const pinCoords = getPincodeCoordinates(initialPincode);
    return pinCoords || DEFAULT_COORDS;
  });

  const [isLocatingGPS, setIsLocatingGPS] = useState(false);
  const [pincodeResolved, setPincodeResolved] = useState(false);
  const [resolvedAddress, setResolvedAddress] = useState<LocationMeta | null>(() => {
    const cleanPin = initialPincode?.replace(/\D/g, "");
    if (cleanPin && cleanPin.length === 6) {
      return { pincode: cleanPin, formattedAddress: `PIN: ${cleanPin}` };
    }
    return null;
  });
  const [isResolvingAddress, setIsResolvingAddress] = useState(false);
  const [pincodeBoundary, setPincodeBoundary] = useState<PincodeBoundaryShape | null>(null);

  // Load Google-Maps-style PINCODE boundary polygon (and auto-sense if unloaded)
  useEffect(() => {
    const cleanPin = (resolvedAddress?.pincode || initialPincode || "").replace(/\D/g, "");
    if (!isOpen || cleanPin.length !== 6) {
      setPincodeBoundary(null);
      return;
    }
    let cancelled = false;
    loadSinglePincodeBoundary(cleanPin)
      .then((shape) => {
        if (!cancelled) setPincodeBoundary(shape);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialPincode, resolvedAddress?.pincode]);

  // When modal opens, center on Pincode if provided and no prior coords set
  useEffect(() => {
    if (isOpen) {
      if (initialCoords && initialCoords.lat && initialCoords.lng) {
        setCoords(initialCoords);
        setPincodeResolved(true);
      } else if (initialPincode && initialPincode.length >= 3) {
        if (initialPincode.length === 6) {
          // Try internal pincode API first
          fetch(`/api/pincode/${initialPincode}`)
            .then(res => res.json())
            .then(data => {
              if (data && data.lat && data.lng) {
                setCoords({ lat: Number(data.lat), lng: Number(data.lng) });
                setPincodeResolved(true);
              } else {
                throw new Error("No coordinates");
              }
            })
            .catch(() => {
              const pinCoords = getPincodeCoordinates(initialPincode);
              if (pinCoords) {
                setCoords(pinCoords);
                setPincodeResolved(true);
              } else {
                setCoords(DEFAULT_COORDS);
                setPincodeResolved(false);
              }
            });
        } else {
          // Fallback to coarse 3-digit mapping
          const pinCoords = getPincodeCoordinates(initialPincode);
          if (pinCoords) {
            setCoords(pinCoords);
            setPincodeResolved(true);
          } else {
            setCoords(DEFAULT_COORDS);
            setPincodeResolved(false);
          }
        }
      }
    }
  }, [isOpen, initialPincode, initialCoords]);

  // One-click GPS Location Grabber
  const handleUseCurrentGPS = () => {
    if (!navigator.geolocation) {
      toast.error(t("loc_no_geo", "Geolocation is not supported by your browser"));
      return;
    }

    setIsLocatingGPS(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocatingGPS(false);
        const newCoords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        setCoords(newCoords);
        toast.success(t("loc_gps_locked", "Locked to your current GPS location!"));
      },
      (error) => {
        setIsLocatingGPS(false);
        console.warn("GPS error:", error);
        if (error.code === error.PERMISSION_DENIED) {
          toast.error(t("loc_gps_denied", "Location permission denied. Please allow location access or drag the map pin."));
        } else {
          toast.error(t("loc_gps_err", "Unable to retrieve GPS coordinates. Please drag the pin on map."));
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Live reverse geocode when coordinates change
  useEffect(() => {
    if (!coords || !coords.lat || !coords.lng) return;
    setIsResolvingAddress(true);

    // 1. Authoritative polygon-based PIN resolution (India Post official boundaries + loaded shard)
    const polygonPin =
      resolvePincodeFromCoordinates(coords) ||
      (pincodeBoundary && isPointInBoundaryRings(coords, pincodeBoundary.rings)
        ? pincodeBoundary.pincode
        : null);
    const immediatePin = polygonPin || (initialPincode && initialPincode.length === 6 && initialPincode !== "302001" ? initialPincode : undefined);

    if (immediatePin) {
      setResolvedAddress(prev => ({
        ...prev,
        pincode: immediatePin,
        formattedAddress: prev?.formattedAddress || `Area in PIN ${immediatePin}`
      }));
    }

    const timer = setTimeout(() => {
      fetch(`/api/geo/reverse?lat=${coords.lat}&lng=${coords.lng}`)
        .then(res => res.json())
        .then(data => {
          if (data && !data.error) {
            const apiPin = String(data.pincode || "").replace(/\D/g, "");
            // Server proxy enforces authoritative polygon-first PIN lock; preserve specific user PIN if API couldn't resolve one
            const finalPin =
              polygonPin ||
              (apiPin.length === 6 && apiPin !== "302001" ? apiPin : undefined) ||
              (initialPincode && initialPincode.length === 6 ? initialPincode : apiPin || undefined);

            const locality = data.locality || "";
            const shortAddr =
              [locality, data.city || data.district].filter(Boolean).join(", ") ||
              String(data.display_name || "").split(", ").slice(0, 3).join(", ") ||
              "";
            setResolvedAddress({
              pincode: finalPin || undefined,
              locality,
              formattedAddress: shortAddr,
            });
          } else if (polygonPin) {
            setResolvedAddress(prev => ({
              ...prev,
              pincode: polygonPin,
              formattedAddress: prev?.formattedAddress || `Area around PIN ${polygonPin}`
            }));
          }
        })
        .catch(() => {
          if (polygonPin) {
            setResolvedAddress(prev => ({
              ...prev,
              pincode: polygonPin,
              formattedAddress: prev?.formattedAddress || `Area around PIN ${polygonPin}`
            }));
          }
        })
        .finally(() => setIsResolvingAddress(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [coords, initialPincode, pincodeBoundary]);

  // Compute nearest verified Delivery Hubs with real road-adjusted distances
  const activePinForHubs = (resolvedAddress?.pincode || initialPincode || "").replace(/\D/g, "");
  const nearestHubs = React.useMemo(() => {
    if (activePinForHubs.length !== 6) return [];
    const hubs = getVerifiedQuadrants(activePinForHubs);
    if (!hubs || hubs.length === 0) return [];
    return hubs
      .map((h) => {
        const distKm =
          typeof h.lat === "number" && typeof h.lng === "number"
            ? Number(calculateRoadDistanceKm(coords, { lat: h.lat, lng: h.lng }).toFixed(1))
            : null;
        return { id: `${activePinForHubs}:${h.zone}`, name: h.zone, distKm };
      })
      .sort((a, b) => (a.distKm ?? 999) - (b.distKm ?? 999));
  }, [activePinForHubs, coords]);

  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const effectiveHub = nearestHubs.find((h) => h.id === selectedHubId) || nearestHubs[0] || null;

  const handleConfirmLocation = () => {
    const googleMapsUrl = `https://maps.google.com/?q=${coords.lat},${coords.lng}`;

    // Authoritative check
    const polygonPin = resolvePincodeFromCoordinates(coords);
    let confirmedPin = polygonPin || resolvedAddress?.pincode;

    if (initialPincode && initialPincode.length === 6 && initialPincode !== "302001") {
      if (!confirmedPin || confirmedPin === "302001") {
        confirmedPin = polygonPin || initialPincode;
      }
    }

    const finalMeta: LocationMeta = {
      ...(resolvedAddress || {}),
      pincode: confirmedPin || resolvedAddress?.pincode || (initialPincode && initialPincode.length === 6 ? initialPincode : undefined),
      hub_id: effectiveHub?.id,
      hub_name: effectiveHub?.name,
      coord_source: "gps_gate",
    };

    onConfirm(coords, googleMapsUrl, finalMeta);
    toast.success(t("loc_pinned_ok", "Installation location pinned successfully!"));
    onClose();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.98 }}
          transition={{ duration: 0.25 }}
          className="relative w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 flex flex-col max-h-[92vh] sm:max-h-[85vh] overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white">{t("loc_title", "Pin Your Installation Location")}</h3>
                <p className="text-[11px] text-slate-300">
                  {initialPincode ? t("loc_pin_sub", "Default centered on PIN: {pin}", { pin: initialPincode }) : t("loc_drag_sub", "Drag pin to your exact building or gate")}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Helper Bar */}
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-slate-600 font-medium">
              <Compass className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>
                {initialPincode ? (
                  <>{t("loc_ref_pin", "Referred from Pincode:")} <strong>{initialPincode}</strong></>
                ) : (
                  t("loc_drag_gate", "Drag pin to pinpoint entrance")
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={handleUseCurrentGPS}
              disabled={isLocatingGPS}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-full font-bold text-[11px] shadow-xs active:scale-95 transition-all disabled:opacity-50 whitespace-normal text-center leading-snug"
            >
              {isLocatingGPS ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" /> {t("loc_locating", "Locating...")}
                </>
              ) : (
                <>
                  <Crosshair className="w-3 h-3 shrink-0" /> {t("loc_use_gps", "Use My Current GPS")}
                </>
              )}
            </button>
          </div>

          {/* Interactive Map Canvas — Official Google Dynamic Maps (with automatic OSM fallback) */}
          <div className="relative w-full h-[320px] sm:h-[380px] bg-slate-100">
            <UnifiedMap
              center={coords}
              zoom={16}
              height="100%"
              showBasemapToggle
              widgetKey="customer-pin-gate"
              onMapClick={(lat, lng) => setCoords({ lat, lng })}
              polygons={
                pincodeBoundary && pincodeBoundary.rings.length > 0
                  ? [
                      {
                        id: `pin-boundary-${pincodeBoundary.pincode}`,
                        rings: pincodeBoundary.rings,
                        color: "#d93025",
                        fillColor: "#d93025",
                        fillOpacity: 0.04,
                        weight: 2.2,
                        dashArray: "4, 6",
                        tooltip: `PIN ${pincodeBoundary.pincode} Official Boundary`,
                      },
                    ]
                  : []
              }
              markers={[
                {
                  id: "user-location",
                  lat: coords.lat,
                  lng: coords.lng,
                  color: "#0057D9",
                  draggable: true,
                  onDragEnd: (lat, lng) => setCoords({ lat, lng }),
                }
              ]}
            />

            {/* Float Badge with Coordinates */}
            <div className="absolute bottom-3 left-3 right-3 pointer-events-none z-10">
              <div className="bg-white/95 backdrop-blur-md rounded-xl p-2.5 shadow-md border border-slate-200/80 flex items-center justify-between text-xs pointer-events-auto">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="font-mono font-bold text-slate-800 text-[11px] truncate">
                    {coords.lat.toFixed(5)}°N, {coords.lng.toFixed(5)}°E
                  </span>
                </div>
                <a
                  href={`https://maps.google.com/?q=${coords.lat},${coords.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 shrink-0 ml-2"
                >
                  <span>{t("loc_preview", "Preview")}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-4 bg-white border-t border-slate-200 flex flex-col gap-2.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {/* Resolved address display + India Post lock pill */}
            {(resolvedAddress?.formattedAddress || isResolvingAddress) && (
              <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-slate-700">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold text-[11px] sm:text-xs break-words text-slate-900">
                      {isResolvingAddress ? t("loc_detecting", "Detecting area & address...") : resolvedAddress?.formattedAddress}
                    </p>
                    {!isResolvingAddress && resolvedAddress?.pincode && (
                      <p className="text-[10px] text-emerald-700 font-medium">
                        {t("loc_verified_india_post", "Verified by India Post boundary")}
                      </p>
                    )}
                  </div>
                </div>
                {resolvedAddress?.pincode && (
                  <span className="text-[10px] bg-blue-50 border border-blue-200 text-[#0057D9] font-mono font-bold px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                    {t("loc_pin_prefix", "PIN: {pin}", { pin: resolvedAddress.pincode })}
                  </span>
                )}
              </div>
            )}

            {/* Auto-matched Nearest Hub Distance Chips (wraps cleanly — never truncates 4th chip) */}
            {nearestHubs.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {t("loc_nearest_hub", "Nearest Local Area / Hub")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {nearestHubs.map((hub) => {
                    const isActive = effectiveHub?.id === hub.id;
                    return (
                      <button
                        key={hub.id}
                        type="button"
                        onClick={() => setSelectedHubId(hub.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors whitespace-nowrap ${
                          isActive
                            ? "bg-[#0057D9] text-white border-[#0057D9]"
                            : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"
                        }`}
                      >
                        {hub.name}
                        {hub.distKm !== null ? ` · ${hub.distKm} km` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors whitespace-normal leading-snug"
              >
                {t("loc_cancel", "Cancel")}
              </button>

              <button
                type="button"
                onClick={handleConfirmLocation}
                className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md shadow-emerald-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 min-h-[44px] h-auto whitespace-normal text-center leading-snug"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t("loc_confirm", "Confirm This Pinpoint")}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
