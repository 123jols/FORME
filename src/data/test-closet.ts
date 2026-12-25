/** The test closet from docs/FIT_CHECK.md: five of everything, to try the wardrobe with. A piece appears once its garment has a 3D shape. */
import type { ClosetItem, FabricId, FitId } from "@/contracts";

export interface SamplePiece { /** Stays the same for ever: it is saved as ClosetItem.sample. */ key: string; garmentId: string; name: string; hex: string; season: ClosetItem["season"]; fabric?: FabricId; /** Without it the garment's own default. */ fit?: FitId }
const HOT: ClosetItem["season"] = ["hot", "mild"], COOL: ClosetItem["season"] = ["mild", "cool"], ALL: ClosetItem["season"] = ["hot", "mild", "cool"];
const p = (key: string, garmentId: string, name: string, hex: string, season = ALL, fabric?: FabricId, fit?: FitId): SamplePiece => ({ key, garmentId, name, hex, season, ...(fabric ? { fabric } : {}), ...(fit ? { fit } : {}) });

export const TEST_CLOSET: SamplePiece[] = [
  p("polo-cream", "polo-tipped", "Cream tipped polo", "#ece3d0", HOT), p("longsleeve-white", "longsleeve", "White long sleeve", "#f1f0ec"), p("henley-cream", "henley-knit", "Cream knit henley", "#e6dcc8", COOL),
  p("shirt-blue", "shirt-blue", "Light blue shirt", "#b9cbdd"), p("shirt-navy", "shirt-navy-short", "Navy short-sleeve shirt", "#252d3e", HOT),
  p("jeans-black", "wide-denim", "Black baggy jeans", "#2c2c2e", ALL, undefined, "oversized"), p("jeans-light", "wide-denim", "Light blue baggy jeans", "#a9bfd0", ALL, undefined, "oversized"), p("cargo-olive", "cargo-olive", "Olive cargo pants", "#565a45"),
  p("trousers-taupe", "trousers-taupe", "Taupe wide trousers", "#8f8272"), p("shorts-black", "denim-shorts", "Black long denim shorts", "#2a2a2c", HOT),
  p("leather-brown", "leather-jacket-brown", "Brown leather jacket", "#3b2a22", COOL), p("overshirt-beige", "overshirt-beige", "Beige overshirt", "#cdbfa5", COOL), p("wool-charcoal", "jacket-wool-charcoal", "Charcoal wool jacket", "#3d3e41", COOL),
  p("blouson-black", "blouson-black", "Black zip blouson", "#1c1c1d", COOL), p("hoodie-grey", "hoodie", "Grey hoodie", "#8f9091", COOL),
  p("sneakers-white", "court-sneakers", "White low sneakers", "#f3f2ee"), p("sneakers-grey", "retro-sneakers", "Grey suede sneakers", "#8b8a86", ALL, "suede"), p("loafers-black", "loafers", "Black loafers", "#1a1919"),
  p("runners-graphite", "tech-sneakers", "Running shoes", "#54565a"), p("slides-black", "slides", "Black slides", "#1d1d1e", HOT),
  p("crossbody-black", "crossbody-black", "Black crossbody bag", "#1b1b1c"), p("cap-black", "cap", "Black cap", "#232324"), p("watch-silver", "watch-silver", "Silver watch", "#c9c9c6"),
  p("chain-silver", "chain", "Silver chain", "#cfcfcc"), p("earphones-white", "earphones-wired", "Wired earphones", "#f2f1ed"),
];
