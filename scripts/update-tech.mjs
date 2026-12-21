
import Parser from 'rss-parser';
import fs from 'fs/promises';
import path from 'path';

const parser = new Parser();

// RSS Feeds for Tech Content
// Google News RSS is sorted by relevance, not by date, so we constrain the query to recent
// articles (`when:30d`) and filter out irrelevant hits (e.g. game class names like "Oracle").
const KEYWORDS =
    '오라클 데이터베이스 (튜닝 OR 신기능 OR 마이그레이션 OR 백업 OR "성능 최적화" OR RAC OR "AI DB" OR 튜토리얼 OR 가이드 OR 예제 OR 실습) when:30d -드루이드 -PoE -Mobalytics';
const TECH_JSON_PATH = path.join(process.cwd(), 'src/data/tech.json');

// Maximum number of new articles added per run
const MAX_NEW_ARTICLES = 5;
// Articles older than this are dropped
const RETENTION_MONTHS = 1;
// Titles matching these patterns are not DB/tech content
const EXCLUDE_PATTERNS = [/드루이드/i, /\bPoE\b/i, /Mobalytics/i];

function toDateString(item) {
    const raw = item.isoDate || item.pubDate;
    if (!raw) return null;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString().split('T')[0];
}

function getCutoffDate() {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - RETENTION_MONTHS);
    return cutoff.toISOString().split('T')[0];
}

// Legacy items may not have a `date` field but their id/slug encodes the creation time (auto-<epoch ms>).
function resolveItemDate(item) {
    if (item.date) return item.date;
    const match = /^auto-(\d{13})(?:-\d+)?$/.exec(item.id || item.slug || '');
    if (match) {
        return new Date(Number(match[1])).toISOString().split('T')[0];
    }
    return null;
}

function normalizeTitle(title) {
    return (title || '').replace(/^\[KR\]\s*/, '').trim();
}

function isDuplicate(list, candidate) {
    const candidateTitle = normalizeTitle(candidate.title);
    return list.some(
        (item) =>
            (item.source_raw_data_id && item.source_raw_data_id === candidate.source_raw_data_id) ||
            normalizeTitle(item.title) === candidateTitle
    );
}

function buildArticle(item, dateStr, suffix) {
    const title = (item.title || '').trim();
    const summary = item.contentSnippet || item.content || '최신 기술 업데이트입니다.';
    const stamp = `${Date.now()}-${suffix}`;

    return {
        id: `auto-${stamp}`,
        title,
        slug: `auto-${stamp}`,
        summary,
        content: `## 1. 개요\n${item.contentSnippet || '내용이 없습니다.'}\n\n## 2. 기술 상세\n본 문서는 자동화된 시스템에 의해 [${title}](${item.link})에서 수집되었습니다.\n\n### 주요 시사점\n- 시스템 모니터링 및 성능 지표 분석이 중요합니다.\n- 클라우드 환경 및 온프레미스 데이터베이스의 최적화 사례를 참고해야 합니다.\n\n## 3. 권장 사항\n공식 문서를 검토하고, 변경 사항을 운영 환경에 적용하기 전에 반드시 테스트 시스템에서 검증하시기 바랍니다.`,
        category: 'Database News',
        tags: ['Oracle', 'Database', 'Performance'],
        db_version: '19c/23c',
        os: 'Linux',
        source_type: 'rss_auto',
        source_raw_data_id: item.guid || item.link,
        date: dateStr,
    };
}

async function fetchTechArticles(existingKo) {
    const feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(KEYWORDS)}&hl=ko&gl=KR&ceid=KR:ko`;

    try {
        const feed = await parser.parseURL(feedUrl);
        const cutoffDate = getCutoffDate();

        // Feed order is relevance-based, so build candidates from ALL items and sort by date.
        const candidates = [];
        for (const item of feed.items || []) {
            if (!item.title || !item.link) continue;
            if (EXCLUDE_PATTERNS.some((pattern) => pattern.test(item.title))) continue;

            const dateStr = toDateString(item);
            if (!dateStr) continue;
            if (dateStr < cutoffDate) continue; // outside the retention window anyway

            candidates.push({ item, dateStr });
        }

        candidates.sort((a, b) => (a.dateStr < b.dateStr ? 1 : a.dateStr > b.dateStr ? -1 : 0));

        const picked = [];
        for (const candidate of candidates) {
            if (picked.length >= MAX_NEW_ARTICLES) break;

            const article = buildArticle(candidate.item, candidate.dateStr, picked.length);
            if (isDuplicate(existingKo, article)) continue;
            if (isDuplicate(picked, article)) continue;

            picked.push(article);
        }

        return picked;
    } catch (error) {
        console.error('Error fetching tech RSS:', error);
        return [];
    }
}

async function updateTech() {
    console.log('Fetching daily tech resource...');

    let currentData = { en: [], ko: [] };
    try {
        const content = await fs.readFile(TECH_JSON_PATH, 'utf-8');
        currentData = JSON.parse(content);
    } catch (err) {
        console.log('Error reading existing tech.json, starting fresh or aborting if critical.');
    }

    currentData.en = Array.isArray(currentData.en) ? currentData.en : [];
    currentData.ko = Array.isArray(currentData.ko) ? currentData.ko : [];

    const newArticles = await fetchTechArticles(currentData.ko);
    console.log(`Found ${newArticles.length} new article(s).`);

    // newArticles is sorted newest first; unshift from the oldest so the newest ends up on top.
    for (const article of [...newArticles].reverse()) {
        console.log(`Adding new article to KO: ${article.title} (${article.date})`);
        currentData.ko.unshift(article);

        if (!isDuplicate(currentData.en, article)) {
            const enArticle = {
                ...article,
                title: `[KR] ${article.title}`,
                summary: `(Korean Article) ${article.summary}`,
            };
            console.log(`Adding new article to EN: ${enArticle.title}`);
            currentData.en.unshift(enArticle);
        }
    }

    if (newArticles.length === 0) {
        console.log('No new article found.');
    }

    // RETENTION POLICY: keep only recent articles.
    // Legacy auto items without `date` get their date recovered from the id; if even that is
    // unknown we keep the item (manual entries) rather than deleting it.
    const cutoffDate = getCutoffDate();
    const filterLegacy = (list) => {
        return list.filter((item) => {
            const dateStr = resolveItemDate(item);
            if (!dateStr) return true;
            return dateStr >= cutoffDate;
        });
    };

    // CLEANUP ROUTINE: Remove duplicates
    const uniqueList = (list) => {
        const seen = new Set();
        return list.filter((item) => {
            const signature = String(item.source_raw_data_id || item.original_title || item.title || '');
            const coreSignature = signature.replace('[KR] ', '');
            if (seen.has(coreSignature)) return false;
            seen.add(coreSignature);
            return true;
        });
    };

    // Apply Filter and Unique
    currentData.ko = uniqueList(filterLegacy(currentData.ko));
    currentData.en = uniqueList(filterLegacy(currentData.en));

    // Keep list size manageable (max 50 is still a good fallback constraint)
    currentData.en = currentData.en.slice(0, 50);
    currentData.ko = currentData.ko.slice(0, 50);

    await fs.writeFile(TECH_JSON_PATH, JSON.stringify(currentData, null, 2));
    console.log(`Successfully updated tech.json. Retention applied. Total items - EN: ${currentData.en.length}, KO: ${currentData.ko.length}`);
}

updateTech();
