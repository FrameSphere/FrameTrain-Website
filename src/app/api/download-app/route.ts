import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyJWT } from '@/lib/jwt';
import { cookies } from 'next/headers';
import { fetchLatestRelease, findInstaller, type GitHubRelease, type Platform } from '@/lib/github-releases';

// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

// Releases kommen aus FrameTrain-Releases, mit Rückfall auf FrameTrain-App
// (siehe lib/github-releases.ts)
async function getLatestRelease(platform: Platform): Promise<GitHubRelease | null> {
  const found = await fetchLatestRelease({ cache: 'no-store' }, platform);
  if (!found) {
    console.error('[Download] Kein veröffentlichtes Release gefunden');
    return null;
  }
  console.log('[Download] Latest release:', found.release.tag_name, 'aus', found.repo);
  return found.release;
}

// Der macOS-Build wird ausschließlich für Apple Silicon gebaut (der
// PyTorch-Stack liefert die benötigten Versionen nicht mehr für Intel-Macs).
// Das .dmg-Asset trägt diese Info nicht im Dateinamen, ein sauberer Arch-Guard
// ist hier deshalb nicht möglich — stattdessen wird der Hinweis mit jeder
// Download-Antwort mitgeliefert (die Download-Seite zeigt ihn zusätzlich
// prominent an, bevor überhaupt geladen wird).
const PLATFORM_NOTES: Record<string, string> = {
  mac: 'Der macOS-Build ist ausschließlich für Apple Silicon (M1/M2/M3/M4). Auf Intel-Macs startet die App nicht.',
};


/**
 * Konto mit gültigem Zugang ermitteln: über das Login (Website) oder einen
 * aktiven API-Key. null = kein Zugang.
 */
async function accountWithAccess(apiKey?: string, token?: string): Promise<string | null> {
  try {
    // Check JWT token (logged in user)
    if (token) {
      const decoded = verifyJWT(token);
      if (decoded?.userId) {
        const user = await prisma.user.findUnique({
          where: { id: decoded.userId },
          select: { id: true, hasPaid: true },
        });
        if (user?.hasPaid) return user.id;
        if (!apiKey) return null;
      }
    }

    // Check API key (CLI users)
    if (apiKey) {
      const key = await prisma.apiKey.findUnique({
        where: { key: apiKey },
        select: { isActive: true, userId: true },
      });
      return key?.isActive ? key.userId : null;
    }

    return null;
  } catch (error) {
    console.error('Access verification error:', error);
    return null;
  }
}

/** Login-Cookie als JWT, falls der Nutzer auf der Website angemeldet ist. */
async function getCurrentUserToken(): Promise<string | undefined> {
  return (await cookies()).get('auth-token')?.value;
}

const SOURCES = ['start', 'download', 'dashboard'];

/** Download am Konto speichern. Ein Fehler hier darf den Download nie verhindern. */
async function saveDownload(userId: string, platform: string, filename: string, version: string, source: string | null) {
  try {
    await prisma.appDownload.create({
      data: {
        userId,
        platform,
        format: filename.split('.').pop()?.toLowerCase().slice(0, 20) || 'unbekannt',
        version: version.slice(0, 40),
        source: source && SOURCES.includes(source) ? source : 'api',
      },
    });
  } catch (error) {
    console.error('Download konnte nicht gespeichert werden:', error);
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const platform = searchParams.get('platform');
    const apiKey = searchParams.get('key');
    const authHeader = request.headers.get('authorization');
    // Bearer-Token (CLI/App) oder – für den Ein-Klick-Download auf der
    // Website – das Login-Cookie des angemeldeten Nutzers.
    const token = authHeader?.replace('Bearer ', '') || (await getCurrentUserToken());

    // Validate platform
    if (!platform || !['windows', 'mac', 'linux'].includes(platform)) {
      return NextResponse.json(
        { error: 'Ungültige Plattform. Bitte wähle: windows, mac oder linux' },
        { status: 400 }
      );
    }

    // Verify access (API key or JWT token)
    const userId = await accountWithAccess(apiKey || undefined, token || undefined);
    
    if (!userId) {
      return NextResponse.json(
        { 
          error: 'Zugriff verweigert',
          message: 'Ungültiger API-Key oder fehlende Berechtigung. Bitte kaufe zuerst eine Lizenz auf https://frame-train.com'
        },
        { status: 403 }
      );
    }

    // Get latest release from GitHub
    const release = await getLatestRelease(platform as Platform);
    
    if (!release) {
      return NextResponse.json(
        { 
          error: 'Release nicht gefunden',
          message: 'Es ist noch keine Version verfügbar. Bitte versuche es später erneut.'
        },
        { status: 404 }
      );
    }

    // Find the correct asset for the platform
    const asset = findInstaller(release.assets, platform, searchParams.get('format'));
    
    if (!asset) {
      return NextResponse.json(
        { 
          error: 'Download nicht verfügbar',
          message: `Für ${platform} ist noch kein Installer verfügbar.`
        },
        { status: 404 }
      );
    }

    await saveDownload(userId, platform, asset.name, release.tag_name, searchParams.get('source'));

    // Return download URL (redirect or JSON)
    const returnUrl = searchParams.get('redirect') === 'true';
    
    if (returnUrl) {
      // Direct redirect to GitHub download
      return NextResponse.redirect(asset.browser_download_url);
    } else {
      // Return JSON with download info
      return NextResponse.json({
        success: true,
        version: release.tag_name,
        platform,
        download_url: asset.browser_download_url,
        filename: asset.name,
        size: asset.size,
        size_mb: (asset.size / 1024 / 1024).toFixed(2),
        ...(PLATFORM_NOTES[platform] ? { platform_note: PLATFORM_NOTES[platform] } : {}),
        requires: 'Python 3.10–3.13',
      });
    }

  } catch (error) {
    console.error('Download-Fehler:', error);
    return NextResponse.json(
      { 
        error: 'Download fehlgeschlagen',
        message: error instanceof Error ? error.message : 'Unbekannter Fehler'
      },
      { status: 500 }
    );
  }
}
