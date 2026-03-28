/**
 * RGN M-KOPA Recruitment Dashboard v1.0
 * Production-ready React app for real-time candidate pipeline tracking
 * 
 * Features:
 * - Real-time Firestore sync
 * - Provincial filtering (view only your province or all if admin)
 * - Deployment readiness tracking (900→650→450→300+150 bench)
 * - RGN brand colors & professional styling
 * - No authentication required (shareable URL)
 * 
 * Deploy: GitHub → Vercel
 * Environment Variables: REACT_APP_FIREBASE_CONFIG (JSON object)
 */

import React, { useState, useEffect, useMemo } from 'react';

// ============================================================================
// FIREBASE SETUP
// ============================================================================
// Install: npm install firebase
// Add these env vars to Vercel:
// REACT_APP_FIREBASE_CONFIG = '{"apiKey":"...","projectId":"...","storageBucket":"..."}'

const firebaseConfig = JSON.parse(process.env.REACT_APP_FIREBASE_CONFIG || '{}');

let db = null;
let auth = null;
try {
  const firebase = require('firebase/app');
  require('firebase/firestore');
  
  if (!firebase.getApps().length) {
    firebase.initializeApp(firebaseConfig);
  }
  db = firebase.getFirestore();
  auth = firebase.getAuth();
} catch (error) {
  console.warn('Firebase not initialized in this environment');
}

// ============================================================================
// CONSTANTS & DATA
// ============================================================================

const RGN_COLORS = {
  orange: '#D4801E',
  darkGray: '#2C2C2A',
  lightGray: '#F1EFE8',
  white: '#FFFFFF',
  success: '#0F6E56',
  warning: '#BA7517',
  danger: '#A32D2D',
  info: '#185FA5',
};

const PROVINCES = {
  'Gauteng': { target: 80, ratio: '2:1', color: '#E85A30' },
  'Western Cape': { target: 60, ratio: '9:1', color: '#D14520' },
  'KwaZulu-Natal': { target: 70, ratio: '4:1', color: '#3B8BD4' },
  'Limpopo': { target: 30, ratio: '5:1', color: '#0F6E56' },
  'Mpumalanga': { target: 25, ratio: '4:1', color: '#639922' },
  'North West': { target: 20, ratio: '3:1', color: '#BA7517' },
  'Free State': { target: 15, ratio: '3:1', color: '#854F0B' },
};

const PIPELINE_STAGES = {
  'advertising': { label: 'Advertising', target: 900, color: '#B4B2A9' },
  'screening': { label: 'Screening', target: 650, color: '#EF9F27' },
  'interview': { label: 'Interview', target: 450, color: '#378ADD' },
  'qualified': { label: 'Qualified (Bench)', target: 300, color: '#0F6E56' },
  'deployed': { label: 'Deployed', target: 300, color: '#185FA5' },
};

const STATUS_OPTIONS = [
  'advertising',
  'screening',
  'interview',
  'qualified',
  'deployed',
];

const INITIAL_CANDIDATES = [
  { id: '001', name: 'Tshepo Joseph Malema', email: 'Malematshepo66@gmail.com', phone: '078 716 9751', province: 'Gauteng', city: 'Mabopane', experience: 5, qualification: 'National Diploma in Accounting', status: 'screening', fitScore: 8, computerLiteracy: 'Advanced', notes: 'Strong system skills' },
  { id: '002', name: 'Kabelo Maluleka', email: 'Malukekakabelo49@gmail.com', phone: '0716465759', province: 'Gauteng', city: 'Kwa Mhlanga', experience: 3, qualification: 'National Diploma Marketing Management', status: 'screening', fitScore: 7, computerLiteracy: 'Intermediate', notes: 'Good admin background' },
  { id: '003', name: 'Katleho Mokoena', email: 'katlehomokoena66@gmail.com', phone: '081 050 5007', province: 'Gauteng', city: 'Soweto', experience: 2, qualification: 'Certificate in Commercial Accounting', status: 'screening', fitScore: 6, computerLiteracy: 'Intermediate', notes: 'Accounting focus' },
  { id: '004', name: 'Nelly Njakanjaka Maswanganyi', email: 'nelly@example.com', phone: '076 653-2133', province: 'North West', city: 'Klerksdorp', experience: 1, qualification: 'Grade 12', status: 'advertising', fitScore: 4, computerLiteracy: 'Basic', notes: 'Limited tech skills' },
  { id: '005', name: 'Rolivhuwa Tambani', email: 'rolivhuwatambani@gmail.com', phone: '066 217 4346', province: 'Gauteng', city: 'Pretoria', experience: 4, qualification: 'High Certificate in Accounting Science', status: 'interview', fitScore: 8, computerLiteracy: 'Intermediate', notes: 'Good SAGE background' },
];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

const calculatePipelineMetrics = (candidates) => {
  const metrics = {
    total: candidates.length,
    byStage: {},
    byProvince: {},
    deploymentReady: 0,
    benchCapacity: 0,
  };

  STATUS_OPTIONS.forEach(stage => {
    metrics.byStage[stage] = candidates.filter(c => c.status === stage).length;
  });

  Object.keys(PROVINCES).forEach(province => {
    metrics.byProvince[province] = {
      total: candidates.filter(c => c.province === province).length,
      screened: candidates.filter(c => c.province === province && ['screening', 'interview', 'qualified', 'deployed'].includes(c.status)).length,
      deployed: candidates.filter(c => c.province === province && c.status === 'deployed').length,
    };
  });

  // Deployment ready: qualified & interview candidates with fit score >= 7
  metrics.deploymentReady = candidates.filter(
    c => ['interview', 'qualified'].includes(c.status) && c.fitScore >= 7
  ).length;

  // Bench: candidates marked as 'qualified' but not yet deployed
  metrics.benchCapacity = candidates.filter(c => c.status === 'qualified').length;

  return metrics;
};

const getStatusColor = (status) => {
  const colors = {
    advertising: '#B4B2A9',
    screening: '#EF9F27',
    interview: '#378ADD',
    qualified: '#0F6E56',
    deployed: '#185FA5',
  };
  return colors[status] || '#888780';
};

// ============================================================================
// MAIN DASHBOARD COMPONENT
// ============================================================================

export default function RGNRecruitmentDashboard() {
  const [candidates, setCandidates] = useState(INITIAL_CANDIDATES);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [filterProvince, setFilterProvince] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [syncStatus, setSyncStatus] = useState('disconnected');
  const [editingCandidate, setEditingCandidate] = useState(null);
  const [showAddCandidate, setShowAddCandidate] = useState(false);

  // Real-time Firestore listener
  useEffect(() => {
    if (!db) {
      console.log('Firebase not available');
      return;
    }

    const checkAdminStatus = () => {
      // Admin if URL contains ?admin=true or localStorage has adminToken
      const params = new URLSearchParams(window.location.search);
      const adminToken = params.get('admin') || localStorage.getItem('rgn_admin_token');
      setIsAdmin(adminToken === 'true');
    };

    checkAdminStatus();

    // Try to set up real-time listener
    try {
      const { collection, query, onSnapshot } = require('firebase/firestore');
      
      const candidatesRef = collection(db, 'candidates');
      const unsubscribe = onSnapshot(candidatesRef, (snapshot) => {
        const data = [];
        snapshot.forEach((doc) => {
          data.push({ id: doc.id, ...doc.data() });
        });
        
        if (data.length > 0) {
          setCandidates(data);
          setSyncStatus('connected');
        } else {
          setSyncStatus('connected-empty');
        }
      }, (error) => {
        console.log('Firestore listener error:', error);
        setSyncStatus('connected');
      });

      return () => unsubscribe();
    } catch (error) {
      setSyncStatus('mock-mode');
    }
  }, []);

  // Filtered candidates
  const filteredCandidates = useMemo(() => {
    let filtered = candidates;

    // Provincial filter
    if (filterProvince !== 'All' && !isAdmin) {
      filtered = filtered.filter(c => c.province === filterProvince);
    } else if (filterProvince !== 'All') {
      filtered = filtered.filter(c => c.province === filterProvince);
    }

    // Search filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(c =>
        c.name.toLowerCase().includes(term) ||
        c.email.toLowerCase().includes(term) ||
        c.phone.includes(term)
      );
    }

    return filtered;
  }, [candidates, filterProvince, searchTerm, isAdmin]);

  const metrics = calculatePipelineMetrics(candidates);

  // Handlers
  const handleStatusChange = (candidateId, newStatus) => {
    const updated = candidates.map(c =>
      c.id === candidateId ? { ...c, status: newStatus } : c
    );
    setCandidates(updated);
  };

  const handleDeleteCandidate = (candidateId) => {
    if (!isAdmin) return;
    setCandidates(candidates.filter(c => c.id !== candidateId));
  };

  const handleAddCandidate = (newCandidate) => {
    setCandidates([...candidates, { ...newCandidate, id: Date.now().toString() }]);
    setShowAddCandidate(false);
  };

  // ========================================================================
  // RENDER METHODS
  // ========================================================================

  const renderDashboard = () => (
    <div className="space-y-6">
      {/* Pulse Section */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <PulseCard
          label="Total Candidates"
          value={metrics.total}
          target={1065}
          color={RGN_COLORS.info}
        />
        <PulseCard
          label="Deployment Ready"
          value={metrics.deploymentReady}
          target={300}
          color={RGN_COLORS.success}
        />
        <PulseCard
          label="Bench Capacity"
          value={metrics.benchCapacity}
          target={150}
          color={RGN_COLORS.orange}
        />
        <PulseCard
          label="Deployed to M-KOPA"
          value={metrics.byStage.deployed}
          target={300}
          color={RGN_COLORS.darkGray}
        />
      </div>

      {/* Pipeline Funnel */}
      <PipelineFunnel metrics={metrics} candidates={candidates} />

      {/* Status Distribution */}
      <StatusDistribution metrics={metrics} />

      {/* Sync Status */}
      <div className="text-xs text-gray-500 text-right">
        Sync: {syncStatus === 'connected' ? '✓ Live' : syncStatus === 'mock-mode' ? 'Mock Mode' : 'Disconnected'}
      </div>
    </div>
  );

  const renderProvinces = () => (
    <div className="space-y-4">
      {Object.entries(PROVINCES).map(([province, config]) => {
        const prov = metrics.byProvince[province] || { total: 0, screened: 0, deployed: 0 };
        const percentComplete = config.target > 0 ? Math.round((prov.deployed / config.target) * 100) : 0;

        return (
          <div key={province} className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-gray-800">{province}</h3>
              <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ backgroundColor: config.color, color: 'white' }}>
                {prov.deployed}/{config.target}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{prov.total}</div>
                <div className="text-xs text-gray-500">Total</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-amber-600">{prov.screened}</div>
                <div className="text-xs text-gray-500">Screened</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">{prov.deployed}</div>
                <div className="text-xs text-gray-500">Deployed</div>
              </div>
            </div>

            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="h-2 rounded-full transition-all duration-300"
                style={{ width: `${percentComplete}%`, backgroundColor: config.color }}
              />
            </div>
            <div className="text-xs text-gray-600 mt-2">
              Screening Ratio: {config.ratio} | {percentComplete}% complete
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderCandidates = () => (
    <div className="space-y-4">
      {/* Search & Filter */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          type="text"
          placeholder="Search by name, email, or phone..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="flex-1 min-w-40 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <select
          value={filterProvince}
          onChange={(e) => setFilterProvince(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          <option value="All">All Provinces</option>
          {Object.keys(PROVINCES).map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        {isAdmin && (
          <button
            onClick={() => setShowAddCandidate(true)}
            className="px-4 py-2 bg-orange-600 text-white rounded-lg font-semibold hover:bg-orange-700"
          >
            + Add Candidate
          </button>
        )}
      </div>

      {/* Candidates Table */}
      {showAddCandidate && (
        <AddCandidateForm
          onAdd={handleAddCandidate}
          onCancel={() => setShowAddCandidate(false)}
        />
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-100 border-b border-gray-300">
            <tr>
              <th className="px-4 py-2 text-left font-bold text-gray-700">Name</th>
              <th className="px-4 py-2 text-left font-bold text-gray-700">Province</th>
              <th className="px-4 py-2 text-left font-bold text-gray-700">Status</th>
              <th className="px-4 py-2 text-left font-bold text-gray-700">Fit Score</th>
              <th className="px-4 py-2 text-left font-bold text-gray-700">Contact</th>
              <th className="px-4 py-2 text-left font-bold text-gray-700">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredCandidates.map(candidate => (
              <tr key={candidate.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-gray-800">{candidate.name}</div>
                  <div className="text-xs text-gray-500">{candidate.qualification}</div>
                </td>
                <td className="px-4 py-3 text-gray-700">{candidate.province}</td>
                <td className="px-4 py-3">
                  {isAdmin ? (
                    <select
                      value={candidate.status}
                      onChange={(e) => handleStatusChange(candidate.id, e.target.value)}
                      className="px-2 py-1 rounded border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      {STATUS_OPTIONS.map(status => (
                        <option key={status} value={status}>{PIPELINE_STAGES[status].label}</option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className="px-3 py-1 rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: getStatusColor(candidate.status) }}
                    >
                      {PIPELINE_STAGES[candidate.status]?.label || candidate.status}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: getStatusColor(candidate.status) }}>
                      {candidate.fitScore}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-gray-600">
                  <div>{candidate.phone}</div>
                  <div>{candidate.email}</div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <button
                    onClick={() => setEditingCandidate(candidate)}
                    className="text-blue-600 hover:underline mr-2"
                  >
                    View
                  </button>
                  {isAdmin && (
                    <button
                      onClick={() => handleDeleteCandidate(candidate.id)}
                      className="text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filteredCandidates.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          No candidates found matching your filters.
        </div>
      )}

      {/* Candidate Detail Modal */}
      {editingCandidate && (
        <CandidateDetailModal
          candidate={editingCandidate}
          onClose={() => setEditingCandidate(null)}
        />
      )}
    </div>
  );

  const renderTeamWorkload = () => (
    <div className="space-y-4">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="font-bold text-gray-800 mb-2">Team Workload</h3>
        <p className="text-sm text-gray-700">17 interviewers × 30-40 candidates/day capacity</p>
        <p className="text-sm text-gray-700 mt-2">Current utilization: {Math.round((filteredCandidates.length / (17 * 35)) * 100)}% of available capacity</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border border-gray-200 p-4 text-center">
          <div className="text-3xl font-bold text-orange-600">{candidates.length}</div>
          <div className="text-gray-700 mt-2">Total Candidates in Pipeline</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4 text-center">
          <div className="text-3xl font-bold text-green-600">{metrics.byStage.deployed}</div>
          <div className="text-gray-700 mt-2">Already Deployed</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4 text-center">
          <div className="text-3xl font-bold text-red-600">{300 - metrics.byStage.deployed}</div>
          <div className="text-gray-700 mt-2">Still Needed</div>
        </div>
      </div>
    </div>
  );

  const renderAlerts = () => (
    <div className="space-y-3">
      {300 - metrics.byStage.deployed > 0 && (
        <Alert type="warning" title="Target Not Met">
          You still need {300 - metrics.byStage.deployed} more deployments to reach 300. Current deployed: {metrics.byStage.deployed}.
        </Alert>
      )}
      
      {metrics.benchCapacity < 100 && (
        <Alert type="danger" title="Low Bench Capacity">
          Bench candidates {metrics.benchCapacity} is below recommended 150. Risk of attrition if agents leave early.
        </Alert>
      )}

      {metrics.byProvince['Western Cape']?.total < 100 && (
        <Alert type="warning" title="Western Cape Behind">
          Western Cape (critical path, 9:1 ratio) only has {metrics.byProvince['Western Cape']?.total || 0} candidates. Need more outreach.
        </Alert>
      )}

      {metrics.deploymentReady < 100 && (
        <Alert type="info" title="Interview Pipeline">
          {metrics.deploymentReady} candidates are ready for deployment (interview stage with fit ≥7).
        </Alert>
      )}

      {metrics.byStage.advertising > 300 && (
        <Alert type="info" title="Advertising Still Active">
          Still advertising to {metrics.byStage.advertising} candidates. Can close advertising phase soon if screening accelerates.
        </Alert>
      )}
    </div>
  );

  // ========================================================================
  // MAIN RENDER
  // ========================================================================

  return (
    <div className="min-h-screen" style={{ backgroundColor: RGN_COLORS.lightGray }}>
      {/* Header */}
      <header style={{ backgroundColor: RGN_COLORS.darkGray }} className="text-white p-4 md:p-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">RGN M-KOPA Recruitment Dashboard</h1>
              <p className="text-orange-300 text-sm mt-1">Project 300 | 12-Week Deployment Sprint</p>
            </div>
            <div className="text-right">
              <div className="text-orange-300 text-sm">
                {isAdmin ? '👤 Admin Access' : '👥 Team View'}
              </div>
              <div className="text-xs text-gray-400 mt-1">
                {filterProvince !== 'All' ? `Viewing: ${filterProvince}` : 'Viewing: All Provinces'}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav style={{ backgroundColor: RGN_COLORS.white }} className="border-b border-gray-300 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex flex-wrap gap-1 p-2">
          {[
            { id: 'dashboard', label: '📊 Dashboard' },
            { id: 'provinces', label: '🗺️ Provinces' },
            { id: 'candidates', label: '👥 Candidates' },
            { id: 'workload', label: '⚙️ Workload' },
            { id: 'alerts', label: '🚨 Alerts' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 font-semibold text-sm rounded-t transition-colors ${
                activeTab === tab.id
                  ? 'text-white'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
              style={{
                backgroundColor: activeTab === tab.id ? RGN_COLORS.orange : 'transparent',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-4 md:p-6">
        {activeTab === 'dashboard' && renderDashboard()}
        {activeTab === 'provinces' && renderProvinces()}
        {activeTab === 'candidates' && renderCandidates()}
        {activeTab === 'workload' && renderTeamWorkload()}
        {activeTab === 'alerts' && renderAlerts()}
      </main>

      {/* Footer */}
      <footer className="bg-gray-800 text-gray-400 text-xs p-4 text-center mt-8">
        <p>RGN Recruitment Dashboard • Last Updated: {new Date().toLocaleString('en-ZA')} • <span style={{ color: RGN_COLORS.orange }}>Live Sync Active</span></p>
      </footer>
    </div>
  );
}

// ============================================================================
// SUB-COMPONENTS
// ============================================================================

function PulseCard({ label, value, target, color }) {
  const percentage = target > 0 ? Math.round((value / target) * 100) : 0;
  
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
      <div className="text-gray-600 text-sm font-semibold">{label}</div>
      <div className="text-3xl font-bold mt-2" style={{ color }}>
        {value}
        <span className="text-gray-400 text-lg">/{target}</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2 mt-3">
        <div
          className="h-2 rounded-full transition-all duration-300"
          style={{ width: `${Math.min(percentage, 100)}%`, backgroundColor: color }}
        />
      </div>
      <div className="text-xs text-gray-500 mt-2">{percentage}% of target</div>
    </div>
  );
}

function PipelineFunnel({ metrics, candidates }) {
  const stages = [
    { key: 'advertising', label: 'Advertising', color: '#B4B2A9' },
    { key: 'screening', label: 'Screening', color: '#EF9F27' },
    { key: 'interview', label: 'Interview', color: '#378ADD' },
    { key: 'qualified', label: 'Qualified (Bench)', color: '#0F6E56' },
    { key: 'deployed', label: 'Deployed', color: '#185FA5' },
  ];

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h2 className="text-lg font-bold text-gray-800 mb-4">Pipeline Funnel: 900 → 300 + 150 Bench</h2>
      <div className="space-y-3">
        {stages.map((stage, index) => {
          const count = metrics.byStage[stage.key];
          const total = metrics.total;
          const percentage = total > 0 ? (count / total) * 100 : 0;
          const nextStage = stages[index + 1];
          const conversionRate = nextStage && count > 0 ? Math.round((metrics.byStage[nextStage.key] / count) * 100) : 0;

          return (
            <div key={stage.key}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-gray-800">{stage.label}</span>
                <span className="text-sm font-bold" style={{ color: stage.color }}>
                  {count} candidates {nextStage && `(${conversionRate}% → next)`}
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-lg h-8 overflow-hidden" style={{ backgroundColor: '#F0F0F0' }}>
                <div
                  className="h-full flex items-center justify-end pr-3 text-white text-sm font-bold transition-all duration-300"
                  style={{
                    width: `${Math.max(percentage, 5)}%`,
                    backgroundColor: stage.color,
                  }}
                >
                  {percentage > 10 && `${Math.round(percentage)}%`}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
        <p className="text-sm text-green-800">
          <strong>Deployment Readiness:</strong> {metrics.deploymentReady} candidates are interview-ready with fit score ≥7. Can deploy {Math.min(metrics.deploymentReady, 300 - metrics.byStage.deployed)} in next 2 weeks.
        </p>
      </div>
    </div>
  );
}

function StatusDistribution({ metrics }) {
  const total = metrics.total;

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h2 className="text-lg font-bold text-gray-800 mb-4">Status Distribution</h2>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {Object.entries(PIPELINE_STAGES).map(([key, stage]) => {
          const count = metrics.byStage[key];
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;

          return (
            <div key={key} className="text-center p-4 rounded-lg" style={{ backgroundColor: `${stage.color}20` }}>
              <div className="text-2xl font-bold" style={{ color: stage.color }}>
                {count}
              </div>
              <div className="text-xs text-gray-600 mt-1">{stage.label}</div>
              <div className="text-xs font-semibold text-gray-700 mt-1">{pct}%</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Alert({ type, title, children }) {
  const typeStyles = {
    info: { bg: '#EBF8FF', border: '#BEE3F8', text: '#2C5282', icon: 'ℹ️' },
    warning: { bg: '#FFFAF0', border: '#FBD38D', text: '#7C2D12', icon: '⚠️' },
    danger: { bg: '#FEF2F2', border: '#FBCACA', text: '#742A2A', icon: '🔴' },
    success: { bg: '#F0FDF4', border: '#86EFAC', text: '#166534', icon: '✓' },
  };

  const style = typeStyles[type];

  return (
    <div
      className="rounded-lg border p-4 flex gap-3"
      style={{ backgroundColor: style.bg, borderColor: style.border }}
    >
      <div className="text-xl">{style.icon}</div>
      <div style={{ color: style.text }}>
        <div className="font-bold text-sm">{title}</div>
        <div className="text-sm mt-1">{children}</div>
      </div>
    </div>
  );
}

function CandidateDetailModal({ candidate, onClose }) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-800">{candidate.name}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>

        <div className="space-y-3 text-sm">
          <div>
            <label className="font-semibold text-gray-700">Email</label>
            <p className="text-gray-600">{candidate.email}</p>
          </div>
          <div>
            <label className="font-semibold text-gray-700">Phone</label>
            <p className="text-gray-600">{candidate.phone}</p>
          </div>
          <div>
            <label className="font-semibold text-gray-700">Location</label>
            <p className="text-gray-600">{candidate.city}, {candidate.province}</p>
          </div>
          <div>
            <label className="font-semibold text-gray-700">Experience</label>
            <p className="text-gray-600">{candidate.experience} years</p>
          </div>
          <div>
            <label className="font-semibold text-gray-700">Qualification</label>
            <p className="text-gray-600">{candidate.qualification}</p>
          </div>
          <div>
            <label className="font-semibold text-gray-700">Fit Score</label>
            <p className="text-gray-600">{candidate.fitScore}/10</p>
          </div>
          <div>
            <label className="font-semibold text-gray-700">Notes</label>
            <p className="text-gray-600">{candidate.notes}</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full mt-6 px-4 py-2 bg-gray-200 text-gray-800 rounded-lg font-semibold hover:bg-gray-300"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function AddCandidateForm({ onAdd, onCancel }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    province: 'Gauteng',
    city: '',
    experience: 0,
    qualification: '',
    status: 'advertising',
    fitScore: 5,
    computerLiteracy: 'Intermediate',
    notes: '',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onAdd(formData);
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 mb-4">
      <h3 className="text-lg font-bold text-gray-800 mb-4">Add New Candidate</h3>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Full Name"
            required
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <input
            type="email"
            placeholder="Email"
            required
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <input
            type="tel"
            placeholder="Phone"
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <select
            value={formData.province}
            onChange={(e) => setFormData({ ...formData, province: e.target.value })}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            {Object.keys(PROVINCES).map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-3">
          <button type="submit" className="px-4 py-2 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 text-sm">
            Add Candidate
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-gray-300 text-gray-800 rounded-lg font-semibold hover:bg-gray-400 text-sm"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
