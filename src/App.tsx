import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  Crosshair,
  KeyRound,
  List,
  Maximize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sun,
  X,
} from "lucide-react";
import { CustomPinModal } from "./components/CustomPinModal";
import { DetailDrawer } from "./components/DetailDrawer";
import { FilterPanel, type DataMetaSummary } from "./components/FilterPanel";
import { ListView } from "./components/ListView";
import { ProgressModal } from "./components/ProgressModal";
import { SyncModal } from "./components/SyncModal";
import { CORE_CATEGORIES, REGION_META, formatMoney } from "./constants";
import {
  formatStoryBadge,
  getItemUnlockKeys,
  recommendedMilestonesForChapter,
  type UnlockStatus,
} from "./progression";
import {
  checkUpstreamLastModified,
  fetchNewUpstreamHiddenItems,
  isUpstreamNewer,
  loadLiveDelta,
  saveLiveDelta,
  type ChangelogEntry,
} from "./liveSync";
import { LeonidaMap, type LeonidaMapHandle } from "./map/LeonidaMap";
import {
  DEFAULT_FILTERS,
  anyExtraEnabled,
  decodeProgressFromHash,
  isCoreCategory,
  loadFilters,
  loadProgress,
  loadViewport,
  matchesFilters,
  saveFilters,
  saveProgress,
  saveViewport,
} from "./storage";
import type {
  ChapterNum,
  CoreCategoryId,
  DistrictGeo,
  FenceContact,
  FilterState,
  HiddenLocation,
  MapLabel,
  MilestoneKey,
  RegionId,
  SavedViewport,
  StoryProgressSnapshot,
  UserProgress,
} from "./types";

type PanelTab = "filter" | "list" | "codes";

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() => (typeof window !== "undefined" ? window.innerWidth >= 960 : true));
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 960px)");
    const onChange = () => setDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return desktop;
}

export default function App() {
  const isDesktop = useIsDesktop();
  const mapHandleRef = useRef<LeonidaMapHandle | null>(null);
  const initialViewportRef = useRef<SavedViewport | null>(loadViewport());
  const deepLinkAppliedRef = useRef(false);
  const pendingFlyRef = useRef<{ x: number; y: number; zoom: number } | null>(null);

  const [baseLocations, setBaseLocations] = useState<HiddenLocation[]>([]);
  const [extraLocations, setExtraLocations] = useState<HiddenLocation[]>([]);
  const [liveDelta, setLiveDelta] = useState<HiddenLocation[]>(() => loadLiveDelta());
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);
  const [remoteLastModified, setRemoteLastModified] = useState<string | null>(null);
  const [upstreamAvailable, setUpstreamAvailable] = useState(false);
  const [extraLoaded, setExtraLoaded] = useState(false);
  const [extraLoading, setExtraLoading] = useState(false);
  const [dataMeta, setDataMeta] = useState<DataMetaSummary | null>(null);
  const [fences, setFences] = useState<FenceContact[]>([]);
  const [districts, setDistricts] = useState<DistrictGeo[]>([]);
  const [labels, setLabels] = useState<MapLabel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>(() => loadFilters());
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());

  const [selectedLocId, setSelectedLocId] = useState<string | null>(null);
  const [selectedFenceId, setSelectedFenceId] = useState<string | null>(null);
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  const sheetTouchStartYRef = useRef<number | null>(null);
  const sheetSwipedRef = useRef(false);
  const [panelOpen, setPanelOpen] = useState(() => (typeof window !== "undefined" ? window.innerWidth >= 960 : true));
  const [panelTab, setPanelTab] = useState<PanelTab>("filter");
  const [showSync, setShowSync] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [centerUnits, setCenterUnits] = useState<{ x: number; y: number }>(() =>
    initialViewportRef.current ? { x: initialViewportRef.current.x, y: initialViewportRef.current.y } : { x: 430, y: 490 },
  );

  const [pickMode, setPickMode] = useState(false);
  const [relocateTarget, setRelocateTarget] = useState<HiddenLocation | null>(null);
  const [pickedCoords, setPickedCoords] = useState<{ x: number; y: number } | null>(null);
  const [syncBanner, setSyncBanner] = useState<{ c: string[]; s: string[]; p?: StoryProgressSnapshot } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 2400);
  }, []);

  // Load core datasets + precomputed metadata
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("./data/hidden-locations.json").then((r) => {
        if (!r.ok) throw new Error("无法加载隐藏点位数据");
        return r.json() as Promise<HiddenLocation[]>;
      }),
      fetch("./data/meta.json").then((r) => (r.ok ? (r.json() as Promise<DataMetaSummary>) : null)),
      fetch("./data/changelog.json").then((r) => (r.ok ? (r.json() as Promise<ChangelogEntry[]>) : [])),
      fetch("./data/fences.json").then((r) => (r.ok ? (r.json() as Promise<FenceContact[]>) : [])),
      fetch("./data/districts.json").then((r) => (r.ok ? (r.json() as Promise<DistrictGeo[]>) : [])),
      fetch("./data/labels.json").then((r) => (r.ok ? (r.json() as Promise<MapLabel[]>) : [])),
    ])
      .then(([locs, meta, log, fens, dists, labs]) => {
        if (!alive) return;
        setBaseLocations(locs);
        setDataMeta(meta);
        setChangelog(Array.isArray(log) ? log : []);
        setFences(fens);
        setDistricts(dists);
        setLabels(labs);
        setLoading(false);
        // Quietly check if upstream Open GTA 6 Map published newer data than this build
        void checkUpstreamLastModified().then((remoteLm) => {
          if (!alive || !remoteLm) return;
          setRemoteLastModified(remoteLm);
          if (isUpstreamNewer(remoteLm, meta?.upstreamLastModified)) {
            setUpstreamAvailable(true);
          }
        });
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : "数据加载失败");
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Lazy-load extended 2,386 hidden locations when user enables any extended toggle (or via ?loc=)
  const ensureExtraLoaded = useCallback(async () => {
    if (extraLoaded || extraLoading) return;
    setExtraLoading(true);
    try {
      const res = await fetch("./data/extra-hidden.json");
      if (!res.ok) throw new Error("扩展隐藏数据加载失败");
      const data = (await res.json()) as HiddenLocation[];
      setExtraLocations(data);
      setExtraLoaded(true);
      showToast(`已加载全量扩展库（+${data.length.toLocaleString()} 处）`);
    } catch {
      showToast("扩展数据加载失败，请稍后重试");
    } finally {
      setExtraLoading(false);
    }
  }, [extraLoaded, extraLoading, showToast]);

  useEffect(() => {
    if (anyExtraEnabled(filters) && !extraLoaded && !extraLoading) {
      void ensureExtraLoaded();
    }
  }, [filters, extraLoaded, extraLoading, ensureExtraLoaded]);

  // Detect URL hash progress sync from another device
  useEffect(() => {
    const incoming = decodeProgressFromHash();
    if (incoming && (incoming.c.length > 0 || incoming.s.length > 0 || incoming.p)) {
      setSyncBanner(incoming);
    }
  }, []);

  useEffect(() => {
    setDrawerExpanded(false);
  }, [selectedLocId, selectedFenceId]);

  // Persist filters, progress, and live delta cache
  useEffect(() => {
    saveFilters(filters);
  }, [filters]);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    saveLiveDelta(liveDelta);
  }, [liveDelta]);

  // Auto-prune any liveDelta items that were already absorbed into synced server datasets
  useEffect(() => {
    if (liveDelta.length === 0 || baseLocations.length === 0) return;
    const known = new Set([...baseLocations.map((x) => x.id), ...extraLocations.map((x) => x.id)]);
    const remaining = liveDelta.filter((x) => !known.has(x.id));
    if (remaining.length !== liveDelta.length) setLiveDelta(remaining);
  }, [baseLocations, extraLocations, liveDelta]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "[") setPanelOpen((v) => !v);
      if (e.key === "Escape") {
        if (pickMode || relocateTarget) {
          setPickMode(false);
          setRelocateTarget(null);
          setPickedCoords(null);
        } else {
          setSelectedLocId(null);
          setSelectedFenceId(null);
          setShowSync(false);
          setShowProgressModal(false);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickMode, relocateTarget]);

  const allLocations = useMemo<HiddenLocation[]>(() => {
    const seen = new Set<string>();
    const merged: HiddenLocation[] = [];
    for (const item of [...baseLocations, ...extraLocations, ...liveDelta, ...progress.customLocations]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
    return merged.map((item) => {
      const ov = progress.coordOverrides[item.id];
      return ov ? { ...item, x: ov.x, y: ov.y } : item;
    });
  }, [baseLocations, extraLocations, liveDelta, progress.customLocations, progress.coordOverrides]);

  const handleLivePull = useCallback(async (): Promise<string> => {
    let curExtra = extraLocations;
    if (!extraLoaded) {
      const res = await fetch("./data/extra-hidden.json");
      if (res.ok) {
        curExtra = (await res.json()) as HiddenLocation[];
        setExtraLocations(curExtra);
        setExtraLoaded(true);
      }
    }
    const excludedRes = await fetch("./data/excluded-ids.json");
    const excludedIds = excludedRes.ok ? ((await excludedRes.json()) as string[]) : [];
    const existingIds = new Set([
      ...baseLocations.map((x) => x.id),
      ...curExtra.map((x) => x.id),
      ...excludedIds,
      ...liveDelta.map((x) => x.id),
      ...progress.customLocations.map((x) => x.id),
    ]);
    const { added, upstreamLastModified, upstreamTotal } = await fetchNewUpstreamHiddenItems(existingIds);
    if (upstreamLastModified) {
      setRemoteLastModified(upstreamLastModified);
      setUpstreamAvailable(isUpstreamNewer(upstreamLastModified, dataMeta?.upstreamLastModified));
    }
    if (added.length === 0) {
      return `已是最新！已对比上游 ${upstreamTotal.toLocaleString()} 条点位，暂无新增隐藏点。`;
    }
    setLiveDelta((prev) => [...prev, ...added]);
    const hasExtraNew = added.some((x) => x.isExtra);
    showToast(`已实时补充 ${added.length} 处最新隐藏点`);
    return `成功补充 ${added.length} 处最新隐藏点！${hasExtraNew ? "（部分属于扩展分类，请在筛选栏打开对应开关查看）" : ""}`;
  }, [baseLocations, extraLocations, extraLoaded, liveDelta, progress.customLocations, dataMeta?.upstreamLastModified, showToast]);

  // Handle ?loc=<id> deep-link once data is loaded
  useEffect(() => {
    if (deepLinkAppliedRef.current || baseLocations.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get("loc");
    if (!targetId) {
      deepLinkAppliedRef.current = true;
      return;
    }
    const found = allLocations.find((l) => l.id === targetId);
    if (found) {
      deepLinkAppliedRef.current = true;
      setSelectedLocId(found.id);
      if (!isCoreCategory(found.category)) {
        setFilters((prev) => ({ ...prev, extras: { ...prev.extras, [found.category]: true } }));
      }
      if (mapHandleRef.current) {
        mapHandleRef.current.flyToUnits(found.x, found.y, 2.7);
      } else {
        pendingFlyRef.current = { x: found.x, y: found.y, zoom: 2.7 };
      }
    } else if (!extraLoaded && !extraLoading) {
      void ensureExtraLoaded();
    } else if (extraLoaded) {
      deepLinkAppliedRef.current = true;
    }
  }, [baseLocations, allLocations, extraLoaded, extraLoading, ensureExtraLoaded]);

  const collectedSet = useMemo(() => new Set(progress.collected), [progress.collected]);
  const starredSet = useMemo(() => new Set(progress.starred), [progress.starred]);

  const {
    entries,
    visibleItems,
    categoryCounts,
    collectedInVisible,
    remainingValueMax,
    unlockedVisibleCount,
    lockedHiddenCount,
    lockedCountTotal,
    unlockStatusMap,
    milestoneCounts,
    chapterCounts,
  } = useMemo(() => {
    const counts: Record<CoreCategoryId, number> = {
      weapon: 0,
      gang: 0,
      safe: 0,
      stash: 0,
      lab: 0,
      treasure: 0,
      vehicle: 0,
    };
    const mCounts: Record<MilestoneKey, number> = {
      diving: 0,
      cut_off_tool: 0,
      kitty_labs: 0,
      final_chapter: 0,
    };
    const chCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };

    for (const item of allLocations) {
      if (!filters.showUltimate && item.edition === "ultimate") continue;
      if (isCoreCategory(item.category)) {
        counts[item.category]++;
        if (item.category !== "weapon" && item.tags.includes("weapon")) {
          counts.weapon++;
        }
        chCounts[0]++;
        if (item.minChapter <= 1) chCounts[1]++;
        if (item.minChapter <= 2) chCounts[2]++;
        if (item.minChapter <= 4) chCounts[3]++;
        if (item.minChapter <= 5) chCounts[5]++;
      }
      const keys = getItemUnlockKeys(item);
      for (const mk of ["diving", "cut_off_tool", "kitty_labs", "final_chapter"] as MilestoneKey[]) {
        if (keys.includes(mk)) mCounts[mk]++;
      }
    }

    const visEntries = [];
    const visItems: HiddenLocation[] = [];
    const uMap = new Map<string, UnlockStatus>();
    let collectedCnt = 0;
    let remVal = 0;
    let unlockedVisCnt = 0;
    let hiddenByProgCnt = 0;
    let lockedInVisCnt = 0;

    for (const item of allLocations) {
      const res = matchesFilters(item, filters, collectedSet, starredSet);
      uMap.set(item.id, res.unlockStatus);
      if (res.hiddenByProgress) hiddenByProgCnt++;
      if (!res.visible) continue;
      const collected = collectedSet.has(item.id);
      const starred = starredSet.has(item.id);
      if (res.lockedByChapter) {
        lockedInVisCnt++;
      } else {
        unlockedVisCnt++;
        if (collected) collectedCnt++;
        else remVal += item.totalMax;
      }
      visEntries.push({ item, lockedByChapter: res.lockedByChapter, collected, starred });
      visItems.push(item);
    }
    return {
      entries: visEntries,
      visibleItems: visItems,
      categoryCounts: counts,
      collectedInVisible: collectedCnt,
      remainingValueMax: remVal,
      unlockedVisibleCount: unlockedVisCnt,
      lockedHiddenCount: hiddenByProgCnt,
      lockedCountTotal: hiddenByProgCnt + lockedInVisCnt,
      unlockStatusMap: uMap,
      milestoneCounts: mCounts,
      chapterCounts: chCounts,
    };
  }, [allLocations, filters, collectedSet, starredSet]);

  const selectedLoc = useMemo(
    () => (selectedLocId ? allLocations.find((l) => l.id === selectedLocId) ?? null : null),
    [allLocations, selectedLocId],
  );
  const selectedFence = useMemo(
    () => (selectedFenceId ? fences.find((f) => f.id === selectedFenceId) ?? null : null),
    [fences, selectedFenceId],
  );

  const updateFilters = useCallback((patch: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters((prev) => ({ ...DEFAULT_FILTERS, style: prev.style }));
    showToast("已重置全部筛选条件");
  }, [showToast]);

  const handleChapterPick = useCallback(
    (ch: ChapterNum | 0) => {
      const nextMilestones = recommendedMilestonesForChapter(ch);
      setFilters((prev) => ({
        ...prev,
        chapter: ch,
        milestones: nextMilestones,
        chapterMode: ch === 0 ? "up_to" : prev.chapter === 0 ? "up_to" : prev.chapterMode,
        hideLockedByChapter: ch === 0 ? true : prev.chapter === 0 ? true : prev.hideLockedByChapter,
      }));
      if (ch === 0) showToast("已切回全章自由浏览");
      else if (ch === 1) showToast("已切至 CH1（默认隐藏未解锁点，勾选潜水后开放沉船）");
      else if (ch === 2) showToast("已切至 CH2（已默认解锁潜水，隐藏 CH3+ 点位）");
      else if (ch === 3) showToast("已切至 CH3–4（可按任务勾选切割工具/制毒暗坊）");
      else showToast("已切至 CH5 终章（全部主线内容开放）");
    },
    [showToast],
  );

  const handleUnlockMilestones = useCallback(
    (keys: MilestoneKey[]) => {
      setFilters((prev) => {
        const next = { ...prev.milestones };
        for (const k of keys) next[k] = true;
        return { ...prev, milestones: next };
      });
      showToast("已更新已解锁任务/工具");
    },
    [showToast],
  );

  const applyPreset = useCallback(
    (preset: "safe_early" | "big_cash" | "free_weapons" | "free_vehicles" | "all") => {
      if (preset === "safe_early") {
        setFilters((prev) => ({
          ...DEFAULT_FILTERS,
          style: prev.style,
          chapter: 2,
          chapterMode: "up_to",
          hideLockedByChapter: true,
          milestones: recommendedMilestonesForChapter(2),
          combat: { none: true, optional: false, required: false },
          hideCollected: true,
        }));
        showToast("已切换：前 2 章无战斗白嫖点位");
      } else if (preset === "big_cash") {
        setFilters((prev) => ({
          ...DEFAULT_FILTERS,
          style: prev.style,
          minValue: 10000,
          hideCollected: true,
        }));
        showToast("已切换：预估 ≥$10k 高收益点位");
      } else if (preset === "free_weapons") {
        setFilters((prev) => ({
          ...DEFAULT_FILTERS,
          style: prev.style,
          categories: { weapon: true, gang: false, safe: false, stash: false, lab: false, treasure: false, vehicle: false },
          onlyPermanentWeapons: true,
        }));
        showToast("已切换：全图免费永久独特武器（含据点掉落）");
      } else if (preset === "free_vehicles") {
        setFilters((prev) => ({
          ...DEFAULT_FILTERS,
          style: prev.style,
          categories: { weapon: false, gang: false, safe: false, stash: false, lab: false, treasure: false, vehicle: true },
        }));
        showToast("已切换：全图特殊载具（含组装车/坦克/战机/名车）");
      } else {
        setFilters((prev) => ({ ...DEFAULT_FILTERS, style: prev.style }));
        showToast("已恢复核心高价值隐藏点");
      }
      if (!isDesktop) setPanelOpen(false);
    },
    [isDesktop, showToast],
  );

  const handleFlyRegion = useCallback(
    (region: RegionId | "all") => {
      updateFilters({ region });
      if (region === "all") mapHandleRef.current?.fitAll();
      else {
        const meta = REGION_META[region];
        mapHandleRef.current?.flyToUnits(meta.center[0], meta.center[1], meta.zoom);
      }
      if (!isDesktop) setPanelOpen(false);
    },
    [isDesktop, updateFilters],
  );

  const toggleCollected = useCallback((id: string) => {
    setProgress((prev) => {
      const has = prev.collected.includes(id);
      return {
        ...prev,
        collected: has ? prev.collected.filter((x) => x !== id) : [...prev.collected, id],
      };
    });
  }, []);

  const toggleStarred = useCallback((id: string) => {
    setProgress((prev) => {
      const has = prev.starred.includes(id);
      return {
        ...prev,
        starred: has ? prev.starred.filter((x) => x !== id) : [...prev.starred, id],
      };
    });
  }, []);

  const handleNextNearby = useCallback(
    (from: HiddenLocation) => {
      const unlockedOnly = entries.filter((e) => !e.collected && !e.lockedByChapter && e.item.id !== from.id);
      const candidates = unlockedOnly
        .filter((e) => e.item.category === from.category)
        .sort((a, b) => Math.hypot(a.item.x - from.x, a.item.y - from.y) - Math.hypot(b.item.x - from.x, b.item.y - from.y));
      const fallback = unlockedOnly.sort(
        (a, b) => Math.hypot(a.item.x - from.x, a.item.y - from.y) - Math.hypot(b.item.x - from.x, b.item.y - from.y),
      );
      const next = candidates[0] ?? fallback[0];
      if (!next) {
        showToast(filters.chapter > 0 ? "当前进度下已无未获取的已解锁点位！" : "当前筛选下已无未获取点位！");
        return;
      }
      setSelectedFenceId(null);
      setSelectedLocId(next.item.id);
      mapHandleRef.current?.flyToUnits(next.item.x, next.item.y, 2.7);
    },
    [entries, filters.chapter, showToast],
  );

  const handlePickCoords = useCallback(
    (coords: { x: number; y: number }) => {
      if (relocateTarget) {
        setProgress((prev) => ({
          ...prev,
          coordOverrides: { ...prev.coordOverrides, [relocateTarget.id]: coords },
        }));
        showToast(`已微调「${relocateTarget.name}」坐标至 (${coords.x.toFixed(1)}, ${coords.y.toFixed(1)})`);
        setRelocateTarget(null);
        setPickMode(false);
        setPickedCoords(null);
        return;
      }
      setPickedCoords(coords);
    },
    [relocateTarget, showToast],
  );

  const handleSaveCustom = useCallback(
    (item: HiddenLocation) => {
      setProgress((prev) => ({
        ...prev,
        customLocations: [...prev.customLocations, item],
      }));
      setPickedCoords(null);
      setPickMode(false);
      setSelectedLocId(item.id);
      showToast(`已添加自定义隐藏点：${item.name}`);
    },
    [showToast],
  );

  const handleDeleteCustom = useCallback(
    (id: string) => {
      setProgress((prev) => ({
        ...prev,
        customLocations: prev.customLocations.filter((x) => x.id !== id),
        collected: prev.collected.filter((x) => x !== id),
        starred: prev.starred.filter((x) => x !== id),
      }));
      setSelectedLocId(null);
      showToast("已删除自定义点位");
    },
    [showToast],
  );

  const handleViewportChange = useCallback((vp: SavedViewport) => {
    saveViewport(vp);
    setCenterUnits({ x: vp.x, y: vp.y });
  }, []);

  const applySyncMerge = (mode: "merge" | "replace") => {
    if (!syncBanner) return;
    setProgress((prev) => ({
      ...prev,
      collected: mode === "replace" ? syncBanner.c : [...new Set([...prev.collected, ...syncBanner.c])],
      starred: mode === "replace" ? syncBanner.s : [...new Set([...prev.starred, ...syncBanner.s])],
    }));
    if (syncBanner.p) {
      const p = syncBanner.p;
      setFilters((prev) => ({
        ...prev,
        chapter: p.chapter,
        chapterMode: p.chapterMode,
        hideLockedByChapter: p.hideLockedByChapter,
        milestones: p.milestones,
      }));
    }
    history.replaceState(null, "", location.pathname + location.search);
    setSyncBanner(null);
    showToast(mode === "replace" ? "已替换为链接中的进度" : "已合并跨设备进度");
  };

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.chapter > 0) n++;
    if (filters.region !== "all") n++;
    if (filters.minValue > 0) n++;
    if (filters.onlyPermanentWeapons) n++;
    if (filters.onlyNoToolRequired) n++;
    if (filters.onlyStarred) n++;
    if (filters.hideCollected) n++;
    if (anyExtraEnabled(filters)) n++;
    if (!filters.combat.none || !filters.combat.optional || !filters.combat.required) n++;
    if (CORE_CATEGORIES.some((k) => !filters.categories[k])) n++;
    return n;
  }, [filters]);

  const selectFromList = useCallback(
    (item: HiddenLocation) => {
      setSelectedFenceId(null);
      setSelectedLocId(item.id);
      mapHandleRef.current?.flyToUnits(item.x, item.y, 2.7);
      if (!isDesktop) setPanelOpen(false);
    },
    [isDesktop],
  );

  const renderPanelContent = (mobileClose?: () => void) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 pt-3 pb-2 border-b border-white/10 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#ff6b4a] to-[#e84393] text-[11px] font-black text-white shadow">
              VI
            </span>
            <h1 className="text-[15px] font-bold tracking-tight text-[#f5efe6]">Leonida 暗图</h1>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200/90">
              全量隐藏
            </span>
          </div>
          <p className="mt-0.5 text-[10.5px] text-slate-400">
            排除银行/商店/武器店/主线必得
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={resetFilters}
            title="重置筛选"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {mobileClose && (
            <button
              type="button"
              onClick={mobileClose}
              aria-label="关闭面板"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1 px-3 py-2 border-b border-white/10 bg-white/[0.02] shrink-0">
        {(
          [
            ["filter", "筛选", SlidersHorizontal],
            ["list", "清单", List],
            ["codes", "密码表", KeyRound],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = panelTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPanelTab(key)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition ${
                active
                  ? "bg-white/12 text-white shadow-inner border border-white/15"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {panelTab === "filter" ? (
        <FilterPanel
          filters={filters}
          meta={dataMeta}
          totalLoadedCount={allLocations.length}
          visibleCount={unlockedVisibleCount}
          collectedInVisible={collectedInVisible}
          remainingValueMax={remainingValueMax}
          categoryCounts={categoryCounts}
          extraLoading={extraLoading}
          lockedHiddenCount={lockedHiddenCount}
          onChange={updateFilters}
          onChapterPick={handleChapterPick}
          onOpenProgress={() => setShowProgressModal(true)}
          onFlyRegion={handleFlyRegion}
          onQuickPreset={applyPreset}
        />
      ) : (
        <ListView
          mode={panelTab}
          items={visibleItems}
          collectedSet={collectedSet}
          unlockStatusMap={unlockStatusMap}
          centerUnits={centerUnits}
          onSelect={selectFromList}
          onToggleCollected={toggleCollected}
        />
      )}
    </div>
  );

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[#07111f] text-[#f5efe6] ${selectedLoc || selectedFence ? "drawer-open" : ""}`}>
      <LeonidaMap
        entries={entries}
        fences={fences}
        districts={districts}
        labels={labels}
        styleMode={filters.style}
        showFences={filters.showFences}
        showDistricts={filters.showDistricts}
        selectedId={selectedLocId ?? selectedFenceId}
        pickMode={pickMode}
        pickedCoords={pickedCoords}
        initialViewport={initialViewportRef.current}
        desktopLeftPadding={isDesktop && panelOpen ? 352 : 24}
        onSelectLocation={(id) => {
          setSelectedFenceId(null);
          setSelectedLocId(id);
          const hit = allLocations.find((x) => x.id === id);
          if (hit) mapHandleRef.current?.flyToUnits(hit.x, hit.y, isDesktop ? 2.4 : 2.3);
        }}
        onSelectFence={(id) => {
          setSelectedLocId(null);
          setSelectedFenceId(id);
          const hit = fences.find((x) => x.id === id);
          if (hit) mapHandleRef.current?.flyToUnits(hit.x, hit.y, 2.5);
        }}
        onClearSelection={() => {
          setSelectedLocId(null);
          setSelectedFenceId(null);
        }}
        onPickCoords={handlePickCoords}
        onViewportChange={handleViewportChange}
        onMapReady={(h) => {
          mapHandleRef.current = h;
          if (pendingFlyRef.current) {
            const target = pendingFlyRef.current;
            pendingFlyRef.current = null;
            h.flyToUnits(target.x, target.y, target.zoom);
          }
        }}
      />

      {loading && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07111f]/90 backdrop-blur">
          <div className="text-center space-y-2">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff6b4a] to-[#e84393] font-black text-white animate-pulse">
              VI
            </div>
            <p className="text-sm text-slate-300">正在加载 Leonida 隐藏战利品数据…</p>
          </div>
        </div>
      )}
      {error && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 glass-panel rounded-xl px-4 py-3 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Desktop Left Floating Sidebar */}
      {isDesktop && panelOpen && (
        <aside className="fixed top-3 left-3 bottom-3 z-20 w-[336px] glass-panel rounded-2xl overflow-hidden flex flex-col">
          {renderPanelContent()}
        </aside>
      )}

      {/* Top Compact HUD */}
      <div
        className={`fixed top-3 z-20 flex items-center gap-1 sm:gap-2 transition-all pt-safe ${
          isDesktop ? (panelOpen ? "left-[360px] right-14" : "left-3 right-14") : "left-2 right-2"
        }`}
      >
        {(!isDesktop || !panelOpen) && (
          <button
            type="button"
            onClick={() => {
              setPanelTab("filter");
              setPanelOpen(true);
            }}
            className="glass-chip inline-flex h-8 sm:h-9 items-center gap-1 sm:gap-1.5 rounded-xl px-2 sm:px-3 text-[11.5px] sm:text-[12.5px] font-semibold text-[#f5efe6] hover:bg-white/10 active:scale-95 transition shrink-0"
          >
            {isDesktop ? <PanelLeftOpen className="h-4 w-4 text-cyan-300" /> : <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-300" />}
            <span>筛选</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[#ff6b4a] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>
        )}

        {isDesktop && panelOpen && (
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            title="收起面板（快捷键 [ ）"
            className="glass-chip inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-300 hover:text-white shrink-0"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}

        {/* Story Progress quick capsule */}
        <button
          type="button"
          onClick={() => setShowProgressModal(true)}
          title={filters.chapter === 0 ? "设置当前主线章节与已解锁工具" : "调整当前主线进度"}
          className={`glass-chip inline-flex h-8 sm:h-9 items-center gap-1 rounded-xl px-1.5 sm:px-2.5 text-[11px] sm:text-[12px] font-semibold transition shrink-0 whitespace-nowrap active:scale-95 ${
            filters.chapter > 0
              ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-200"
              : "text-amber-200 hover:bg-white/10"
          }`}
        >
          <Compass className="hidden sm:inline h-3.5 w-3.5 shrink-0" />
          <span>{formatStoryBadge(filters.chapter, filters.milestones)}</span>
        </button>

        {/* Quick Safe Code shortcut on mobile */}
        {!isDesktop && (
          <button
            type="button"
            onClick={() => {
              setPanelTab("codes");
              setPanelOpen(true);
            }}
            title="密码速查表"
            className="glass-chip inline-flex h-8 w-8 items-center justify-center rounded-xl text-amber-300 hover:bg-white/10 transition shrink-0"
          >
            <KeyRound className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Status Pill */}
        <div className="glass-chip inline-flex h-8 sm:h-9 items-center gap-1 sm:gap-2 rounded-xl px-1.5 sm:px-3 text-[10.5px] sm:text-[12px] min-w-0 shrink-0 whitespace-nowrap">
          <span className="font-mono font-bold text-emerald-300 shrink-0">
            {collectedInVisible}/{unlockedVisibleCount}
          </span>
          <span className="text-slate-500">·</span>
          <span className="font-mono font-semibold text-amber-300">
            {formatMoney(remainingValueMax)}
          </span>
          {filters.chapter > 0 && lockedCountTotal > 0 && (
            <span className="hidden md:inline rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-200 shrink-0">
              锁{lockedCountTotal}
            </span>
          )}
          {filters.showFences && (
            <span className="hidden sm:inline rounded bg-slate-500/30 px-1.5 py-0.5 text-[10px] text-slate-200 shrink-0">
              销赃参考开
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0" />

        <button
          type="button"
          onClick={() => updateFilters({ style: filters.style === "night" ? "day" : "night" })}
          title={filters.style === "night" ? "切换浅色日间底图" : "切换深色夜间底图"}
          className="glass-chip inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-amber-200 hover:bg-white/10 transition shrink-0"
        >
          {filters.style === "night" ? <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Moon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
        </button>

        <button
          type="button"
          onClick={() => {
            if (pickMode) {
              setPickMode(false);
              setRelocateTarget(null);
              setPickedCoords(null);
            } else {
              setSelectedLocId(null);
              setSelectedFenceId(null);
              setPickMode(true);
              showToast("点击地图任意位置以添加自定义隐藏点");
            }
          }}
          title="新增自定义隐藏点"
          className={`glass-chip inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-1 rounded-xl sm:px-2.5 text-[12px] font-medium transition shrink-0 ${
            pickMode ? "border-amber-400 bg-amber-500/25 text-amber-200" : "text-slate-200 hover:bg-white/10"
          }`}
        >
          {pickMode ? <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-orange-300" />}
          <span className="hidden sm:inline">{pickMode ? "退出标点" : "补点"}</span>
        </button>

        <button
          type="button"
          onClick={() => mapHandleRef.current?.fitAll()}
          title="重置全图视角"
          className="hidden sm:inline-flex glass-chip h-9 w-9 items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 transition shrink-0"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setShowSync(true)}
          title={upstreamAvailable ? "发现上游新数据 · 点击更新或同步" : "更新中心与跨设备同步"}
          className="relative glass-chip inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-cyan-200 hover:bg-white/10 transition shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          {upstreamAvailable && (
            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-cyan-400 ring-2 ring-[#081220]" />
          )}
        </button>
      </div>

      {/* Pick / Relocate banner */}
      {pickMode && !pickedCoords && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 glass-panel rounded-full px-4 py-2 text-[12.5px] font-medium text-amber-200 flex items-center gap-2 whitespace-nowrap pb-safe">
          <Crosshair className="h-4 w-4 animate-spin" style={{ animationDuration: "4s" }} />
          <span>{relocateTarget ? `点击地图新位置以移动「${relocateTarget.name}」` : "轻点地图任意位置放置新隐藏点"}</span>
          <button
            type="button"
            onClick={() => {
              setPickMode(false);
              setRelocateTarget(null);
            }}
            className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white"
          >
            取消
          </button>
        </div>
      )}

      {/* Mobile Bottom Sheet */}
      {!isDesktop && panelOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/50 backdrop-blur-[2px]">
          <div className="flex-1" onClick={() => setPanelOpen(false)} />
          <div className="glass-panel rounded-t-2xl h-[80dvh] max-h-[700px] flex flex-col overflow-hidden pb-safe">
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/25 shrink-0" />
            {renderPanelContent(() => setPanelOpen(false))}
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      {(selectedLoc || selectedFence) && (
        <aside
          className={
            isDesktop
              ? "fixed top-14 right-3 bottom-9 z-20 w-[356px] glass-panel rounded-2xl overflow-hidden flex flex-col min-h-0"
              : `fixed left-0 right-0 bottom-0 z-30 glass-panel rounded-t-2xl overflow-hidden flex flex-col min-h-0 pb-safe transition-[height] duration-200 ease-out ${
                  drawerExpanded ? "h-[86dvh]" : "h-[58dvh]"
                }`
          }
        >
          {!isDesktop && (
            <button
              type="button"
              aria-label={drawerExpanded ? "收起详情至半屏" : "展开详情至全屏"}
              onClick={() => {
                if (sheetSwipedRef.current) {
                  sheetSwipedRef.current = false;
                  return;
                }
                setDrawerExpanded((v) => !v);
              }}
              onTouchStart={(e) => {
                sheetTouchStartYRef.current = e.touches[0]?.clientY ?? null;
                sheetSwipedRef.current = false;
              }}
              onTouchEnd={(e) => {
                const startY = sheetTouchStartYRef.current;
                sheetTouchStartYRef.current = null;
                if (startY === null) return;
                const endY = e.changedTouches[0]?.clientY ?? startY;
                const dy = endY - startY;
                if (dy < -30) {
                  sheetSwipedRef.current = true;
                  setDrawerExpanded(true);
                } else if (dy > 40) {
                  sheetSwipedRef.current = true;
                  if (drawerExpanded) {
                    setDrawerExpanded(false);
                  } else {
                    setSelectedLocId(null);
                    setSelectedFenceId(null);
                  }
                }
              }}
              className="flex w-full flex-col items-center justify-center gap-1 pt-2 pb-1 shrink-0 touch-none cursor-pointer"
            >
              <span className="h-1.5 w-11 rounded-full bg-white/30" />
              <span className="text-[9.5px] leading-none text-slate-400/80">
                {drawerExpanded ? "点按/下滑收起" : "上滑或点按展开"}
              </span>
            </button>
          )}
          <DetailDrawer
            location={selectedLoc}
            fence={selectedFence}
            collected={selectedLoc ? collectedSet.has(selectedLoc.id) : false}
            starred={selectedLoc ? starredSet.has(selectedLoc.id) : false}
            currentChapter={filters.chapter}
            unlockStatus={selectedLoc ? unlockStatusMap.get(selectedLoc.id) : undefined}
            onToggleCollected={toggleCollected}
            onToggleStarred={toggleStarred}
            onNextNearby={handleNextNearby}
            onEnableFences={() => {
              updateFilters({ showFences: true });
              showToast("已开启销赃联系人参考图层");
            }}
            onOpenProgress={() => setShowProgressModal(true)}
            onUnlockMilestones={handleUnlockMilestones}
            onDeleteCustom={handleDeleteCustom}
            onStartRelocate={(item) => {
              setRelocateTarget(item);
              setPickMode(true);
              showToast(`点击地图新位置微调「${item.name}」`);
            }}
            onClose={() => {
              setSelectedLocId(null);
              setSelectedFenceId(null);
            }}
          />
        </aside>
      )}

      {/* Cross-device sync prompt */}
      {syncBanner && (
        <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-50 glass-panel rounded-2xl p-4 sm:w-[400px] space-y-2.5 text-[12.5px]">
          <div className="font-bold text-cyan-200">检测到跨设备进度链接</div>
          <p className="text-slate-300">
            链接包含 <strong>{syncBanner.c.length}</strong> 条已获取、<strong>{syncBanner.s.length}</strong> 条收藏记录
            {syncBanner.p ? "及主线进度设置" : ""}，请选择同步方式：
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => applySyncMerge("merge")}
              className="flex-1 rounded-xl bg-cyan-500/25 border border-cyan-400/50 py-2 font-semibold text-cyan-100"
            >
              合并到本机
            </button>
            <button
              type="button"
              onClick={() => applySyncMerge("replace")}
              className="flex-1 rounded-xl border border-white/15 bg-white/[0.06] py-2 text-slate-200"
            >
              覆盖本机
            </button>
            <button
              type="button"
              onClick={() => {
                history.replaceState(null, "", location.pathname + location.search);
                setSyncBanner(null);
              }}
              className="rounded-xl px-3 py-2 text-slate-400"
            >
              忽略
            </button>
          </div>
        </div>
      )}

      {pickedCoords && !relocateTarget && (
        <CustomPinModal
          coords={pickedCoords}
          onSave={handleSaveCustom}
          onCancel={() => {
            setPickedCoords(null);
            setPickMode(false);
          }}
        />
      )}

      {showProgressModal && (
        <ProgressModal
          filters={filters}
          unlockedVisibleCount={unlockedVisibleCount}
          lockedCountTotal={lockedCountTotal}
          milestoneCounts={milestoneCounts}
          chapterCounts={chapterCounts}
          extraLoaded={extraLoaded}
          onChange={updateFilters}
          onChapterPick={handleChapterPick}
          onClose={() => setShowProgressModal(false)}
        />
      )}

      {showSync && (
        <SyncModal
          progress={progress}
          storyProgress={{
            chapter: filters.chapter,
            chapterMode: filters.chapterMode,
            hideLockedByChapter: filters.hideLockedByChapter,
            milestones: filters.milestones,
          }}
          totalLocations={(dataMeta?.grandTotal ?? allLocations.length) + liveDelta.length}
          meta={dataMeta}
          changelog={changelog}
          upstreamAvailable={upstreamAvailable}
          remoteLastModified={remoteLastModified}
          liveDeltaCount={liveDelta.length}
          onLivePull={handleLivePull}
          onClearLiveDelta={() => setLiveDelta([])}
          onImport={(data, story) => {
            setProgress(data);
            if (story) {
              setFilters((prev) => ({
                ...prev,
                chapter: story.chapter,
                chapterMode: story.chapterMode,
                hideLockedByChapter: story.hideLockedByChapter,
                milestones: story.milestones,
              }));
            }
            showToast("已恢复备份进度");
          }}
          onClearCollected={() => setProgress((prev) => ({ ...prev, collected: [] }))}
          onClose={() => setShowSync(false)}
        />
      )}

      {toast && (
        <div className="fixed top-14 sm:bottom-6 sm:top-auto left-1/2 -translate-x-1/2 z-[60] rounded-full bg-[#0f1f36]/95 border border-white/15 px-4 py-2 text-[12px] text-[#f5efe6] shadow-xl pointer-events-none whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
