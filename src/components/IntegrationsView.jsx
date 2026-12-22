import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  KeyRound,
  Upload,
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  CopyCheck,
  Info,
} from 'lucide-react';
import { api } from '../api';
import { formatDateTime } from '../utils';

export default function IntegrationsView({ currentUser, onDataChanged, onToast }) {
  const isAdmin = currentUser.role === 'admin';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [crmKey, setCrmKey] = useState('');
  const [savingIm, setSavingIm] = useState(false);
  const [syncingIm, setSyncingIm] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  // Import state
  const [importSource, setImportSource] = useState('IndiaMART');
  const [importFormat, setImportFormat] = useState('csv');
  const [importContent, setImportContent] = useState('');
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getIntegrations();
      setData(res);
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    load();
  }, [load]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com';

  function copyText(text, id) {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1600);
    onToast({ type: 'info', message: 'Copied to clipboard.' });
  }

  async function saveIndiaMartKey(e) {
    e.preventDefault();
    setSavingIm(true);
    try {
      await api.updateIndiaMart({ crm_key: crmKey.trim() });
      setCrmKey('');
      onToast({ type: 'success', message: 'IndiaMART Pull API key saved.' });
      await load();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setSavingIm(false);
    }
  }

  async function runIndiaMartSync() {
    setSyncingIm(true);
    try {
      const res = await api.syncIndiaMart(3);
      onToast({
        type: 'success',
        title: 'IndiaMART Pull API Sync Complete',
        message: `Fetched ${res.fetched} • Imported ${res.imported} • Duplicates skipped ${res.duplicates}`,
      });
      await load();
      onDataChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
      await load();
    } finally {
      setSyncingIm(false);
    }
  }

  async function simulate(source, duplicate = false) {
    try {
      const res = await api.simulateIntegration(source, duplicate);
      if (res.result?.status === 'imported') {
        onToast({
          type: 'success',
          title: `${source === 'indiamart' ? 'IndiaMART' : 'Justdial'} Test Lead Imported`,
          message: `Created ${res.result.lead_code} — ${res.result.name}`,
        });
      } else if (res.result?.status === 'duplicate_skipped') {
        onToast({
          type: 'info',
          title: 'Duplicate Protection Worked!',
          message: `Skipped duplicate matching existing lead ${res.result.existing_lead?.lead_code}.`,
        });
      }
      await load();
      onDataChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportContent(text);
    if (file.name.endsWith('.json')) setImportFormat('json');
    else setImportFormat('csv');
  }

  async function handleImport(e) {
    e.preventDefault();
    if (!importContent.trim()) {
      onToast({ type: 'error', message: 'Upload a file or paste CSV/JSON rows first.' });
      return;
    }
    setImporting(true);
    try {
      const res = await api.importLeads({
        source: importSource,
        format: importFormat,
        content: importContent,
      });
      onToast({
        type: 'success',
        title: `Imported ${res.imported} of ${res.total} rows`,
        message: `${res.duplicates} duplicates skipped • ${res.errors} errors`,
      });
      setImportContent('');
      await load();
      onDataChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setImporting(false);
    }
  }

  if (loading || !data) {
    return <div className="py-16 text-center text-sm text-[#5F6368]">Loading integration status...</div>;
  }

  const imWebhookUrl = `${origin}${data.indiamart.webhook_path}?secret=${data.indiamart.webhook_secret}`;
  const jdWebhookUrl = `${origin}${data.justdial.webhook_path}?secret=${data.justdial.webhook_secret}`;

  const justdialEmailTemplate = `Subject: Enable Real-Time Lead Push (API Webhook) for Our Listing

Hello Justdial Support / Account Manager,

Please enable Real-Time Lead Push (Webhook API integration) for our registered business listing and configure incoming enquiries to be sent to the URL below:

Webhook URL: ${jdWebhookUrl}
Method: HTTP GET (or POST JSON)
Expected fields: name, mobileno, email, city, area, category, remarks, leadid

Please send a test enquiry once enabled so we can verify receipt in our CRM.

Thank you!`;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#202124]">
            Justdial &amp; IndiaMART Integrations
          </h1>
          <p className="text-sm text-[#5F6368] mt-0.5">
            Official API &amp; webhook connectors with permanent Lead ID generation, source tracking, and automatic duplicate protection.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E6F4EA] border border-[#B9DFC4] text-xs font-semibold text-[#137333]">
          <ShieldCheck className="w-4 h-4" />
          No Unauthorized Scraping
        </div>
      </div>

      {/* Source Breakdown */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-[#E0E2E6] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">IndiaMART Leads</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#B05B00]">{data.counts.IndiaMART || 0}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E0E2E6] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">Justdial Leads</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#0B5F8A]">{data.counts.Justdial || 0}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E0E2E6] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">Manual Leads</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#202124]">{data.counts.Manual || 0}</p>
        </div>
      </div>

      {/* Two Official Integration Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* IndiaMART */}
        <section className="bg-white rounded-3xl border border-[#E0E2E6] overflow-hidden flex flex-col">
          <div className="px-5 py-4 bg-[#FEF3E2] border-b border-[#F6D6A8] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-[#7A3F00]">IndiaMART LMS API</h2>
              <p className="text-xs text-[#9C5200]">Official Pull API v2 &amp; Push API Webhook</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                data.indiamart.configured
                  ? 'bg-[#E6F4EA] text-[#137333]'
                  : 'bg-white/90 text-[#8C5800] border border-[#E5C28E]'
              }`}
            >
              {data.indiamart.configured ? 'Key Configured' : 'Needs Paid Key'}
            </span>
          </div>

          <div className="p-5 space-y-4 flex-1">
            {/* Official verification requirements */}
            <div className="p-3.5 rounded-2xl bg-[#FFFDF7] border border-[#F2E3C4] space-y-1.5 text-xs text-[#5B492A]">
              <p className="font-semibold text-[#202124] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#B05B00]" /> Official API Requirements Verified
              </p>
              <p>• <strong>Subscription:</strong> {data.indiamart.requirements.tier}</p>
              <p>• <strong>Mode:</strong> {data.indiamart.requirements.mode}</p>
              <p>• <strong>Pull Limits:</strong> {data.indiamart.requirements.pull_limits}</p>
              <p>• <strong>Push Webhook:</strong> {data.indiamart.requirements.push_limits}</p>
            </div>

            {isAdmin ? (
              <>
                {/* Pull API Key Form */}
                <form onSubmit={saveIndiaMartKey} className="space-y-2">
                  <label className="block text-xs font-semibold text-[#202124]">
                    Pull API Key (`GLUSR_CRM_KEY`)
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="w-3.5 h-3.5 text-[#5F6368] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        value={crmKey}
                        onChange={(e) => setCrmKey(e.target.value)}
                        placeholder={data.indiamart.masked_key || 'Paste key from seller.indiamart.com'}
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#DADCE0] text-xs focus:outline-none focus:border-[#B05B00]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingIm || !crmKey.trim()}
                      className="px-3.5 py-2 rounded-xl bg-[#202124] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#5F6368]">
                      Last sync: {data.indiamart.last_sync ? formatDateTime(data.indiamart.last_sync) : 'Never'}
                    </span>
                    <button
                      type="button"
                      onClick={runIndiaMartSync}
                      disabled={syncingIm || !data.indiamart.configured}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#B05B00] hover:bg-[#8E4900] text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingIm ? 'animate-spin' : ''}`} />
                      Sync Last 3 Days
                    </button>
                  </div>
                </form>

                {/* Push API Webhook URL */}
                <div className="space-y-1.5 pt-2 border-t border-[#ECEEF0]">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#202124]">Push API Webhook URL (POST JSON)</label>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.updateIndiaMart({ regenerate_secret: true });
                        load();
                        onToast({ type: 'info', message: 'IndiaMART webhook token rotated.' });
                      }}
                      className="text-[11px] font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      Rotate secret
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 bg-[#F1F3F4] rounded-xl p-2 border border-[#DADCE0]">
                    <code className="text-[10.5px] text-[#202124] truncate flex-1">{imWebhookUrl}</code>
                    <button
                      type="button"
                      onClick={() => copyText(imWebhookUrl, 'im-hook')}
                      className="p-1.5 rounded-lg hover:bg-white cursor-pointer shrink-0"
                    >
                      {copiedId === 'im-hook' ? <Check className="w-3.5 h-3.5 text-[#188038]" /> : <Copy className="w-3.5 h-3.5 text-[#5F6368]" />}
                    </button>
                  </div>
                </div>

                {/* Safe Simulator Buttons */}
                <div className="pt-2 border-t border-[#ECEEF0] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => simulate('indiamart', false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF3E2] hover:bg-[#FCE5C2] border border-[#F6D6A8] text-xs font-semibold text-[#7A3F00] cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    Test Sample Enquiry
                  </button>
                  <button
                    type="button"
                    onClick={() => simulate('indiamart', true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] text-xs font-semibold text-[#3C4043] cursor-pointer"
                  >
                    <CopyCheck className="w-3.5 h-3.5" />
                    Test Dedupe Check
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#5F6368] bg-[#F8F9FA] p-3 rounded-xl">
                API keys and webhook tokens can only be configured by an Admin.
              </p>
            )}
          </div>
        </section>

        {/* Justdial */}
        <section className="bg-white rounded-3xl border border-[#E0E2E6] overflow-hidden flex flex-col">
          <div className="px-5 py-4 bg-[#E8F4FA] border-b border-[#B6DCEB] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-[#0A4E73]">Justdial Lead Push</h2>
              <p className="text-xs text-[#0B5F8A]">Official Real-Time Webhook (GET / POST)</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#E6F4EA] text-[#137333]">
              Endpoint Ready
            </span>
          </div>

          <div className="p-5 space-y-4 flex-1">
            {/* Official verification requirements */}
            <div className="p-3.5 rounded-2xl bg-[#F4FAFD] border border-[#CBE4F0] space-y-1.5 text-xs text-[#2B4E62]">
              <p className="font-semibold text-[#202124] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#0B5F8A]" /> Official API Requirements Verified
              </p>
              <p>• <strong>Portal Status:</strong> {data.justdial.requirements.mode}</p>
              <p>• <strong>Protocol:</strong> {data.justdial.requirements.protocol}</p>
              <p>• <strong>Field Mapping:</strong> {data.justdial.requirements.fields}</p>
            </div>

            {isAdmin ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#202124]">Justdial Webhook URL (GET / POST)</label>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.updateJustdial({ regenerate_secret: true });
                        load();
                        onToast({ type: 'info', message: 'Justdial webhook token rotated.' });
                      }}
                      className="text-[11px] font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      Rotate secret
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 bg-[#F1F3F4] rounded-xl p-2 border border-[#DADCE0]">
                    <code className="text-[10.5px] text-[#202124] truncate flex-1">{jdWebhookUrl}</code>
                    <button
                      type="button"
                      onClick={() => copyText(jdWebhookUrl, 'jd-hook')}
                      className="p-1.5 rounded-lg hover:bg-white cursor-pointer shrink-0"
                    >
                      {copiedId === 'jd-hook' ? <Check className="w-3.5 h-3.5 text-[#188038]" /> : <Copy className="w-3.5 h-3.5 text-[#5F6368]" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#5F6368]">
                    Last enquiry received: {data.justdial.last_sync ? formatDateTime(data.justdial.last_sync) : 'Never'}
                  </p>
                </div>

                {/* Copyable email template */}
                <div className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E0E2E6] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#202124]">
                      Activation Request Email for Justdial Support
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(justdialEmailTemplate, 'jd-email')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      {copiedId === 'jd-email' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      Copy Email
                    </button>
                  </div>
                  <p className="text-[11px] text-[#5F6368] line-clamp-3 font-mono leading-relaxed">
                    {justdialEmailTemplate}
                  </p>
                </div>

                {/* Safe Simulator Buttons */}
                <div className="pt-2 border-t border-[#ECEEF0] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => simulate('justdial', false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F4FA] hover:bg-[#D4EBF7] border border-[#B6DCEB] text-xs font-semibold text-[#0A4E73] cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    Test Sample Enquiry
                  </button>
                  <button
                    type="button"
                    onClick={() => simulate('justdial', true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] text-xs font-semibold text-[#3C4043] cursor-pointer"
                  >
                    <CopyCheck className="w-3.5 h-3.5" />
                    Test Dedupe Check
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#5F6368] bg-[#F8F9FA] p-3 rounded-xl">
                Webhook URLs and activation requests are managed by Admin users.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Authorized CSV / JSON Import */}
      {isAdmin && (
        <section className="bg-white rounded-3xl border border-[#E0E2E6] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#202124] flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#1A73E8]" />
                Authorized CSV / JSON Lead Import
              </h3>
              <p className="text-xs text-[#5F6368]">
                Upload official exports from your Justdial or IndiaMART seller panel. Automatically generates Lead IDs and skips duplicates.
              </p>
            </div>
            <label className="px-3 py-1.5 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] hover:bg-[#F1F3F4] text-xs font-semibold text-[#202124] cursor-pointer">
              Choose .csv / .json File
              <input type="file" accept=".csv,.json,.txt" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <form onSubmit={handleImport} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={importSource}
                onChange={(e) => setImportSource(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#DADCE0] text-xs font-semibold bg-white"
              >
                <option value="IndiaMART">Source: IndiaMART</option>
                <option value="Justdial">Source: Justdial</option>
                <option value="Manual">Source: Manual</option>
              </select>
              <select
                value={importFormat}
                onChange={(e) => setImportFormat(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#DADCE0] text-xs font-semibold bg-white"
              >
                <option value="csv">Format: CSV</option>
                <option value="json">Format: JSON</option>
              </select>
            </div>

            <textarea
              rows={4}
              value={importContent}
              onChange={(e) => setImportContent(e.target.value)}
              placeholder={
                importFormat === 'csv'
                  ? 'name,phone,email,city,category,remarks\nAarav Shah,9820011223,aarav@co.in,Mumbai,Packaging Boxes,Need 2000 qty'
                  : '[{"SENDER_NAME":"Aarav Shah","SENDER_MOBILE":"9820011223","QUERY_PRODUCT_NAME":"Packaging Boxes"}]'
              }
              className="w-full px-3 py-2.5 rounded-xl border border-[#DADCE0] bg-[#FAFAFA] font-mono text-xs focus:outline-none focus:bg-white focus:border-[#1A73E8]"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={importing}
                className="px-5 py-2 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {importing ? 'Importing & Checking Duplicates...' : 'Import Leads'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Sync Logs */}
      <section className="bg-white rounded-3xl border border-[#E0E2E6] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#ECEEF0] flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-[#202124]">Sync &amp; Webhook Activity Log</h3>
          <button
            onClick={load}
            className="text-xs font-semibold text-[#1A73E8] hover:underline cursor-pointer"
          >
            Refresh log
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8F9FA] text-[#5F6368] uppercase text-[10.5px] tracking-wide border-b border-[#ECEEF0]">
              <tr>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Method</th>
                <th className="px-4 py-2.5">Lead ID</th>
                <th className="px-4 py-2.5">Summary</th>
                <th className="px-4 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F4]">
              {data.logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#5F6368]">
                    No integration events recorded yet.
                  </td>
                </tr>
              ) : (
                data.logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFAFA]">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {log.status === 'imported' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Imported
                        </span>
                      ) : log.status === 'duplicate_skipped' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF7E0] text-[#8C5800] font-semibold">
                          <AlertTriangle className="w-3 h-3" /> Duplicate Skipped
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FCE8E6] text-[#C5221F] font-semibold">
                          <XCircle className="w-3 h-3" /> Error
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#202124]">{log.source}</td>
                    <td className="px-4 py-2.5 text-[#5F6368]">{log.method}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#3C4043]">{log.lead_code || '—'}</td>
                    <td className="px-4 py-2.5 text-[#3C4043] max-w-xs truncate">{log.summary}</td>
                    <td className="px-4 py-2.5 text-[#5F6368] whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
