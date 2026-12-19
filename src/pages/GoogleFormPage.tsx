import { ExternalLink, FileSpreadsheet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DEFAULT_PORTAL_SETTINGS,
  fetchPortalSettings,
  toEmbeddableGoogleFormUrl,
  type PortalSettings,
} from '../lib/settingsService';

export function GoogleFormPage() {
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_PORTAL_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchPortalSettings()
      .then((s) => {
        if (active) setSettings(s);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const embedUrl = toEmbeddableGoogleFormUrl(settings.googleFormUrl);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            {settings.googleFormTitle}
          </h1>
          {settings.googleFormDescription && (
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-1">
              {settings.googleFormDescription}
            </p>
          )}
        </div>

        {settings.googleFormUrl && (
          <a
            href={settings.googleFormUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>Open in New Tab</span>
          </a>
        )}
      </div>

      {loading ? (
        <div className="h-[560px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      ) : embedUrl ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 sm:p-4">
          <iframe
            src={embedUrl}
            title={settings.googleFormTitle}
            className="w-full h-[780px] rounded-xl bg-white border border-slate-200 dark:border-slate-800"
          />
        </div>
      ) : settings.googleFormUrl ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <FileSpreadsheet className="h-10 w-10 text-blue-700 dark:text-blue-400 mx-auto mb-3" aria-hidden="true" />
          <p className="text-base font-semibold text-slate-900 dark:text-white mb-2">
            Open the Official Google Form
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Click the button below to complete the form in a new tab.
          </p>
          <a
            href={settings.googleFormUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>Fill Google Form</span>
          </a>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <FileSpreadsheet className="h-10 w-10 text-blue-700 dark:text-blue-400 mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
            Google Form not published yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            The organizing committee hasn&apos;t added the Google Form link yet. Please check back soon.
          </p>
          <Link
            to="/"
            className="inline-flex items-center px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            View Problem Statements
          </Link>
        </div>
      )}
    </div>
  );
}
