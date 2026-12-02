import { useState, useEffect, type FormEvent } from 'react';
import { 
  Home, Users, Settings, MapPin, ChevronRight, CheckSquare, Search, Plus, X, 
  LayoutDashboard, Phone, Mail, DollarSign, Trash2
} from 'lucide-react';

type Tab = 'home' | 'pipeline' | 'contacts' | 'jobs' | 'settings';

interface Lead {
  id: number;
  company: string;
  contact: string;
  location: string;
  value: string;
  status: string;
  description: string;
  contact_id?: number | null;
  custom_fields?: Record<string, unknown> | null;
}

interface Job {
  id: number;
  title: string;
  client: string;
  type: 'One-time' | 'Recurring';
  frequency?: string;
  interval?: number;
  status: 'Pending' | 'In Progress' | 'Completed';
  progress: number;
  tasks: { id: number; title: string; completed: boolean }[];
}

interface Contact {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  address: string | null;
  tags: string | null;
  custom_fields: string | null;
  created_at?: string;
  updated_at?: string;
}

interface Activity {
  id: number;
  subject_type: 'lead' | 'contact' | 'job';
  subject_id: number;
  type: string;
  body: string | null;
  user_id: string | null;
  user_name: string | null;
  occurred_at: string;
}

interface FormField {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select';
  required?: boolean;
  options?: string[];
}

interface Form {
  id: number;
  name: string;
  description: string | null;
  fields: FormField[];
  active: number;
  created_at?: string;
}

interface FormSubmission {
  id: number;
  form_id: number;
  data: Record<string, string | number | null>;
  submitted_by: string | null;
  lead_id: number | null;
  created_at: string;
}

interface TeamUser {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  created_at: string;
}

interface CustomField {
  id: number;
  name: string;
  type: string;
}

interface Automation {
  id: number;
  name: string;
  active: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [contactDrawerTab, setContactDrawerTab] = useState<'details' | 'activity'>('details');
  const [stages, setStages] = useState<string[]>(['New Lead', 'Qualified', 'Proposal', 'Closed Won']);
  const [stageRows, setStageRows] = useState<{ id: number; name: string; position: number }[]>([]);
  const [forms, setForms] = useState<Form[]>([]);
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);

  const [user, setUser] = useState<{ id: string; name: string; email: string; role: string; tenant_id: string } | null | undefined>(undefined);
  const [loginEmail, setLoginEmail] = useState('demo1@example.test');
  const [loginPassword, setLoginPassword] = useState('demo1234');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Register state
  const [isRegister, setIsRegister] = useState(false);
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regBusinessType, setRegBusinessType] = useState('Cleaning');
  const [regOtherBusinessType, setRegOtherBusinessType] = useState('');
  const [regTenantName, setRegTenantName] = useState('');
  const [regError, setRegError] = useState('');
  const [regBusy, setRegBusy] = useState(false);

  const loadJobs = () => {
    fetch('/api/jobs')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setJobs(data);
      })
      .catch(err => console.error("Failed to fetch jobs:", err));
  };

  useEffect(() => {
    fetch('/api/auth/me')
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
        } else {
          setUser(null);
        }
      })
      .catch(() => setUser(null));
  }, []);

  const loadLeads = () => {
    fetch('/api/leads')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setLeads(data);
      })
      .catch(err => console.error("Failed to fetch leads:", err));
  };

  const loadContacts = () => {
    fetch('/api/contacts')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setContacts(data);
      })
      .catch(err => console.error("Failed to fetch contacts:", err));
  };

  const loadStages = () => {
    fetch('/api/pipeline-stages')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) {
          setStageRows(data);
          setStages(data.map((r: { name: string }) => r.name));
        }
      })
      .catch(err => console.error("Failed to fetch stages:", err));
  };

  const loadAutomations = () => {
    fetch('/api/automations')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setAutomations(data);
      })
      .catch(err => console.error("Failed to fetch automations:", err));
  };

  const loadCustomFields = () => {
    fetch('/api/custom-fields')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setCustomFields(data);
      })
      .catch(err => console.error("Failed to fetch custom fields:", err));
  };

  const loadUsers = () => {
    fetch('/api/users')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setUsers(data);
      })
      .catch(err => console.error("Failed to fetch users:", err));
  };

  const loadForms = () => {
    fetch('/api/forms')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setForms(data);
      })
      .catch(err => console.error("Failed to fetch forms:", err));
  };

  const loadActivities = (subjectType: 'lead' | 'contact' | 'job', subjectId: number) => {
    fetch(`/api/activities?subject_type=${subjectType}&subject_id=${subjectId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) setActivities(data);
      })
      .catch(err => reportError('Failed to load activities', err));
  };

  useEffect(() => {
    if (user) {
      loadJobs();
      loadLeads();
      loadContacts();
      loadStages();
      loadForms();
      loadUsers();
      loadCustomFields();
      loadAutomations();
    }
  }, [user]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      setUser(data.user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setRegBusy(true);
    setRegError('');
    try {
      const businessType = regBusinessType === 'Other' && regOtherBusinessType.trim()
        ? regOtherBusinessType.trim()
        : regBusinessType;
      if (!businessType) {
        throw new Error('Please specify your business type');
      }
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: regEmail,
          password: regPassword,
          name: regName,
          business_type: regBusinessType,
          tenant_name: regTenantName.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      setUser(data.user);
      showToast(`Account created for "${data.tenant?.name}" (${data.tenant?.business_type})`);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : String(err));
    } finally {
      setRegBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (err) { console.error('Logout failed:', err); }
    setUser(null);
    setJobs([]);
  };
  const [showFabMenu, setShowFabMenu] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [settingsView, setSettingsView] = useState<'main' | 'team' | 'fields' | 'automations' | 'forms' | 'pipeline'>('main');
  
  const [newStageName, setNewStageName] = useState('');
  const [selectedForm, setSelectedForm] = useState<Form | null>(null);
  const [submissionData, setSubmissionData] = useState<Record<string, string>>({});
  const [submissionBusy, setSubmissionBusy] = useState(false);
  const [viewSubmissionsForm, setViewSubmissionsForm] = useState<Form | null>(null);
  const [viewSubmissionsData, setViewSubmissionsData] = useState<FormSubmission[]>([]);
  const [fieldModal, setFieldModal] = useState<{ id: number | null; name: string; type: string } | null>(null);
  const [fieldModalBusy, setFieldModalBusy] = useState(false);
  const [showFormBuilder, setShowFormBuilder] = useState(false);
  const [builderName, setBuilderName] = useState('');
  const [builderDescription, setBuilderDescription] = useState('');
  const [builderFields, setBuilderFields] = useState<FormField[]>([]);
  
  // Modals & Drawers
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [drawerTab, setDrawerTab] = useState<'details' | 'activity' | 'jobs'>('details');
  
  // Form State
  const [formData, setFormData] = useState({ company: '', contact: '', location: '', value: '', status: 'New Lead', description: '', contact_id: null as number | null });
  
  // New Modals State
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactData, setContactData] = useState({ first_name: '', last_name: '', company: '', email: '', phone: '', address: '' });
  
  const [showJobModal, setShowJobModal] = useState(false);
  const [jobData, setJobData] = useState({ title: '', client: '', type: 'One-time' as 'One-time' | 'Recurring', frequency: 'Weeks', interval: 1 });

  const [jobFilter, setJobFilter] = useState<'all' | 'recurring'>('all');
  const [jobDrawerTab, setJobDrawerTab] = useState<'details' | 'activity'>('details');
  const [activities, setActivities] = useState<Activity[]>([]);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteText, setNoteText] = useState('');

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3000);
  };
  const reportError = (msg: string, err: unknown) => {
    console.error(msg, err);
    showToast(msg);
  };

  const patchLeadField = async (
    field: 'company' | 'contact' | 'location' | 'value' | 'description',
    newValue: string
  ) => {
    if (!selectedLead) return;
    const leadId = selectedLead.id;
    const prevLead = leads.find(l => l.id === leadId);
    if (!prevLead) return;
    if (prevLead[field] === newValue) return;

    setSelectedLead({ ...selectedLead, [field]: newValue });
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, [field]: newValue } : l));

    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: newValue }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      reportError(`Failed to update ${field}`, err);
      setSelectedLead(prevLead);
      setLeads(prev => prev.map(l => l.id === leadId ? prevLead : l));
    }
  };

  if (user === undefined) {
    return (
      <div className="max-w-md mx-auto h-[100dvh] bg-gray-50 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
          <div className="text-gray-400 text-xs">Loading…</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto h-[100dvh] bg-gray-50 flex flex-col justify-center px-6 font-sans">
        <div className="mb-8 text-center">
          <div className="font-bold text-2xl text-indigo-600 tracking-tight">SaaS CRM</div>
          <div className="text-sm text-gray-500 mt-1">
            {isRegister ? 'Create your account' : 'Sign in to continue'}
          </div>
        </div>
        <button
          onClick={() => setIsRegister(!isRegister)}
          className={`text-xs font-semibold ${isRegister ? 'text-indigo-600' : 'text-gray-500'} hover:text-indigo-600 mb-4`}
        >
          {isRegister ? 'Already have an account? Sign in' : 'Don\'t have an account? Sign up'}
        </button>
        <form onSubmit={isRegister ? handleRegister : handleLogin} className="flex flex-col gap-4">
          {isRegister ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Full name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={e => setRegName(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                  placeholder="Jane Smith"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Email</label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={e => setRegEmail(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Password</label>
                <input
                  type="password"
                  required
                  value={regPassword}
                  onChange={e => setRegPassword(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                  placeholder="••••••••"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Business type</label>
                <select
                  required
                  value={regBusinessType}
                  onChange={e => setRegBusinessType(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                >
                  <option value="Cleaning">Cleaning</option>
                  <option value="Renovation">Renovation</option>
                  <option value="Design">Design</option>
                  <option value="Other">Other</option>
                </select>
                {regBusinessType === 'Other' && (
                  <div className="mt-2">
                    <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Specify business type</label>
                    <input
                      type="text"
                      value={regOtherBusinessType}
                      onChange={e => setRegOtherBusinessType(e.target.value)}
                      className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                      placeholder="e.g. Landscaping"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Business name (optional)</label>
                <input
                  type="text"
                  value={regTenantName}
                  onChange={e => setRegTenantName(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                  placeholder="Sparkle Cleaning Co."
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Email</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={e => setLoginEmail(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                  placeholder="••••••••"
                />
              </div>
            </>
          )}
          {isRegister ? regError : loginError && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
              {isRegister ? regError : loginError}
            </div>
          )}
          <button
            type="submit"
            disabled={isRegister ? regBusy : loginBusy}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold py-4 rounded-xl shadow-lg transition"
          >
            {isRegister ? (regBusy ? 'Creating account…' : 'Create Account') : (loginBusy ? 'Signing in…' : 'Sign In')}
          </button>
          <p className="text-center text-xs text-gray-400 mt-2">
            Dev seed: <code>demo1@example.test</code> / <code>demo1234</code>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto h-[100dvh] bg-gray-50 relative flex flex-col overflow-hidden shadow-2xl sm:border-x sm:border-gray-200 font-sans">
      
      {/* Header */}
      <header className="h-14 bg-white flex items-center justify-between px-4 border-b border-gray-100 z-10 flex-shrink-0">
        <div className="font-bold text-lg text-indigo-600 tracking-tight capitalize">
          {activeTab === 'home' ? 'SaaS CRM' : activeTab}
        </div>
        <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm cursor-pointer group relative">
          CV
          {user && (
            <span className={`absolute -right-1 -top-1 flex items-center justify-center min-w-[16px] h-6 px-1.5 ${user.role === 'owner' ? 'bg-red-100 text-red-700' : user.role === 'admin' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'} rounded-full text-[10px] font-bold uppercase`}>
              {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
            </span>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden relative bg-gray-50">
        
        {/* HOME TAB */}
        {activeTab === 'home' && (
          <div className="h-full w-full overflow-y-auto snap-y snap-mandatory scrollbar-hide">
            {leads.length === 0 && (
              <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center snap-start">
                <div className="text-gray-400 text-sm">No leads yet.</div>
                <div className="text-gray-400 text-xs mt-1">Tap the + button to add one.</div>
              </div>
            )}
            {leads.map((lead) => (
              <div key={lead.id} className="h-full w-full snap-start snap-always p-5 flex flex-col bg-white border-b border-gray-100">
                <div className="flex-1 flex flex-col justify-center">
                  <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold w-max mb-4 border border-indigo-100">
                    {lead.status}
                  </div>
                  <h2 className="text-3xl font-bold text-gray-900 leading-tight mb-3">{lead.company}</h2>
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-2">
                    <Users size={16} /><span>{lead.contact}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-8">
                    <MapPin size={16} /><span>{lead.location}</span>
                  </div>
                  <p className="text-gray-700 text-lg leading-relaxed mb-8">"{lead.description}"</p>
                  <div className="text-2xl font-mono font-bold text-gray-900 mb-8">{lead.value}</div>
                </div>
                <div className="pb-4">
                  <button onClick={() => { setSelectedLead(lead); setDrawerTab('details'); }} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3.5 rounded-xl flex items-center justify-center gap-2 transition">
                    View Details <ChevronRight size={20} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* PIPELINE TAB */}
        {activeTab === 'pipeline' && (
          <div className="h-full overflow-x-auto flex gap-4 p-4 items-start snap-x">
            {stages.map(stage => (
              <div key={stage} className="w-72 flex-shrink-0 bg-gray-100 rounded-xl p-3 snap-center flex flex-col gap-3 h-full overflow-y-auto">
                <div className="flex justify-between items-center px-1">
                  <h3 className="font-semibold text-gray-700 text-sm uppercase tracking-wide">{stage}</h3>
                  <span className="bg-gray-200 text-gray-600 text-xs font-bold px-2 py-0.5 rounded-full">
                    {leads.filter(l => l.status === stage).length}
                  </span>
                </div>
                {leads.filter(l => l.status === stage).map(lead => (
                  <div key={lead.id} onClick={() => { setSelectedLead(lead); setDrawerTab('details'); }} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 flex flex-col gap-2 cursor-pointer hover:border-indigo-300 transition">
                    <div className="font-bold text-gray-900">{lead.company}</div>
                    <div className="text-sm text-gray-500">{lead.contact}</div>
                    <div className="text-sm font-mono text-gray-700 mt-2">{lead.value}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* CONTACTS TAB */}
        {activeTab === 'contacts' && (
          <div className="p-4 h-full overflow-y-auto">
            <div className="relative mb-4">
              <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
              <input type="text" placeholder="Search contacts..." className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-indigo-500 bg-white" />
            </div>
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {contacts.length === 0 && (
                <div className="text-center py-12 text-gray-400 text-sm">
                  No contacts yet. Tap the + button to add one.
                </div>
              )}
              {contacts.map(contact => (
                <div key={contact.id} onClick={() => { setSelectedContact(contact); setContactDrawerTab('details'); setShowAddNote(false); setNoteText(''); }} className="p-4 border-b border-gray-100 flex items-center justify-between hover:bg-gray-50 cursor-pointer">
                  <div>
                    <div className="font-semibold text-gray-900">
                      {contact.first_name}{contact.last_name ? ` ${contact.last_name}` : ''}
                    </div>
                    <div className="text-sm text-gray-500">{contact.company ?? contact.email ?? '—'}</div>
                  </div>
                  <ChevronRight size={20} className="text-gray-400" />
                </div>
              ))}
            </div>
          </div>
        )}

                {/* JOBS TAB */}
        {activeTab === 'jobs' && (
          <div className="p-4 h-full overflow-y-auto">
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setJobFilter('all')}
                className={`flex-1 py-2 rounded-lg text-sm font-medium ${jobFilter === 'all' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200'}`}
              >All Jobs</button>
              <button
                onClick={() => setJobFilter('recurring')}
                className={`flex-1 py-2 rounded-lg text-sm font-medium ${jobFilter === 'recurring' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200'}`}
              >Recurring</button>
            </div>

            <div className="space-y-3">
              {jobs.filter(j => jobFilter === 'all' || j.type === 'Recurring').length === 0 && (
                <div className="text-center py-12 text-gray-400 text-sm">
                  {jobFilter === 'recurring' ? 'No recurring jobs.' : 'No jobs yet. Tap the + button to create one.'}
                </div>
              )}
              {jobs.filter(j => jobFilter === 'all' || j.type === 'Recurring').map(job => (
                <div key={job.id} onClick={() => { setSelectedJob(job); setJobDrawerTab('details'); setShowAddNote(false); setNoteText(''); }} className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm cursor-pointer hover:border-indigo-300 transition">
                  <div className="flex justify-between items-center mb-1">
                    <h3 className="font-bold text-gray-900">{job.title}</h3>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                      job.status === 'Completed' ? 'bg-green-100 text-green-700' : 
                      job.status === 'In Progress' ? 'bg-blue-100 text-blue-700' : 
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {job.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mb-3">{job.client} • {job.type} {job.type === 'Recurring' && job.interval && job.frequency && `(Every ${job.interval} ${job.frequency})`}</p>
                  
                  <div className="w-full bg-gray-100 rounded-full h-1.5 mb-1">
                    <div className="bg-indigo-600 h-1.5 rounded-full" style={{ width: `${job.progress}%` }}></div>
                  </div>
                  <div className="text-right text-[10px] font-semibold text-gray-400">{job.progress}% COMPLETE</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="p-4 h-full overflow-y-auto bg-gray-50">
            
            {/* MAIN SETTINGS MENU */}
            {settingsView === 'main' && (
              <div className="space-y-4">
                <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
                  <div onClick={() => setSettingsView('team')} className="p-4 border-b border-gray-100 font-medium hover:bg-gray-50 cursor-pointer flex justify-between items-center">
                    <div className="flex items-center gap-3 text-gray-800"><Users size={18} className="text-gray-400" /> Team Members</div>
                    <ChevronRight size={18} className="text-gray-400" />
                  </div>
                  <div onClick={() => setSettingsView('fields')} className="p-4 border-b border-gray-100 font-medium hover:bg-gray-50 cursor-pointer flex justify-between items-center">
                    <div className="flex items-center gap-3 text-gray-800"><LayoutDashboard size={18} className="text-gray-400" /> Custom Fields</div>
                    <ChevronRight size={18} className="text-gray-400" />
                  </div>
                  <div onClick={() => setSettingsView('automations')} className="p-4 border-b border-gray-100 font-medium hover:bg-gray-50 cursor-pointer flex justify-between items-center">
                    <div className="flex items-center gap-3 text-gray-800"><Settings size={18} className="text-gray-400" /> Automations</div>
                    <ChevronRight size={18} className="text-gray-400" />
                  </div>
                  <div onClick={() => setSettingsView('forms')} className="p-4 border-b border-gray-100 font-medium hover:bg-gray-50 cursor-pointer flex justify-between items-center">
                    <div className="flex items-center gap-3 text-gray-800"><CheckSquare size={18} className="text-gray-400" /> Client Forms</div>
                    <ChevronRight size={18} className="text-gray-400" />
                  </div>
                  <div onClick={() => setSettingsView('pipeline')} className="p-4 border-b border-gray-100 font-medium hover:bg-gray-50 cursor-pointer flex justify-between items-center">
                    <div className="flex items-center gap-3 text-gray-800"><LayoutDashboard size={18} className="text-gray-400" /> Pipeline Settings</div>
                    <ChevronRight size={18} className="text-gray-400" />
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
                  <div onClick={handleLogout} className="p-4 font-medium text-red-600 hover:bg-red-50 cursor-pointer text-center">Sign Out</div>
                </div>
                <p className="text-center text-xs text-gray-400 mt-6">SaaS CRM v1.0.0 • Free Plan</p>
              </div>
            )}

            {/* TEAM MEMBERS SUB-PAGE */}
            {settingsView === 'team' && (
              <div className="space-y-4 animate-in slide-in-from-right-4 fade-in duration-200">
                <button onClick={() => setSettingsView('main')} className="text-sm font-semibold text-indigo-600 mb-2 flex items-center gap-1">&larr; Back</button>
                <div className="flex justify-between items-end mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Team Members</h2>
                    <p className="text-xs text-gray-500">{users.length} user{users.length === 1 ? '' : 's'} · Free Plan</p>
                  </div>
                  <button
                    onClick={() => {
                      if (!user || (user.role !== 'owner' && user.role !== 'admin')) {
                        return showToast('Invite is owner/admin only');
                      }
                      showToast('Invite flow coming in a future phase');
                    }}
                    className={`bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-semibold ${user && user.role !== 'owner' && user.role !== 'admin' ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >+ Invite</button>
                </div>
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm divide-y divide-gray-50">
                  {users.length === 0 && (
                    <div className="p-6 text-center text-gray-400 text-sm">No team members yet.</div>
                  )}
                  {users.map(u => {
                    const initials = (u.name || u.email).substring(0, 2).toUpperCase();
                    const isSelf = user?.id === u.id;
                    return (
                      <div key={u.id} className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs flex-shrink-0">{initials}</div>
                          <div className="min-w-0">
                            <div className="font-semibold text-gray-900 text-sm truncate">
                              {u.name}{isSelf ? ' (You)' : ''}
                            </div>
                            <div className="text-xs text-gray-500 truncate flex items-center gap-1">
                              {u.role}{u.status !== 'active' ? ` · ${u.status}` : ''} · {u.email}
                              <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${u.role === 'owner' ? 'bg-red-100 text-red-700 border border-red-200' : u.role === 'admin' ? 'bg-amber-100 text-amber-700 border border-amber-200' : 'bg-blue-100 text-blue-700 border border-blue-200'}`}>
                                {u.role.charAt(0).toUpperCase() + u.role.slice(1)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CUSTOM FIELDS SUB-PAGE */}
            {settingsView === 'fields' && (
              <div className="space-y-4 animate-in slide-in-from-right-4 fade-in duration-200">
                <button onClick={() => setSettingsView('main')} className="text-sm font-semibold text-indigo-600 mb-2 flex items-center gap-1">&larr; Back</button>
                <div className="flex justify-between items-end mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Custom Fields</h2>
                    <p className={`text-xs font-medium ${customFields.length >= 5 ? 'text-red-600' : 'text-gray-500'}`}>
                      {customFields.length} of 5 fields used{customFields.length >= 5 ? ' — Free plan limit reached' : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (!user || (user.role !== 'owner' && user.role !== 'admin')) {
                        return showToast('Add field is owner/admin only');
                      }
                      if (customFields.length >= 5) {
                        return showToast('Free plan limit: max 5 custom fields');
                      }
                      setFieldModal({ id: null, name: '', type: 'Text' });
                    }}
                    className={`bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-semibold ${(!user || (user.role !== 'owner' && user.role !== 'admin') || customFields.length >= 5) ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >+ Add Field</button>
                </div>
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm divide-y divide-gray-50">
                  {customFields.length === 0 && (
                    <div className="p-6 text-center text-gray-400 text-sm">No custom fields yet.</div>
                  )}
                  {customFields.map(field => (
                    <div key={field.id} className="p-4 flex justify-between items-center gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-800 truncate">{field.name}</div>
                        <div className="text-xs text-gray-500">{field.type}</div>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <button
                          onClick={() => setFieldModal({ id: field.id, name: field.name, type: field.type })}
                          className="text-xs text-indigo-600 font-semibold"
                        >Edit</button>
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/custom-fields/${field.id}`, { method: 'DELETE' });
                              if (!res.ok) {
                                const b = await res.json().catch(() => ({}));
                                showToast(b.error ?? `Failed to remove (HTTP ${res.status})`);
                                return;
                              }
                              setCustomFields(customFields.filter(f => f.id !== field.id));
                              showToast(`Field "${field.name}" removed`);
                            } catch (err) {
                              reportError('Failed to remove field', err);
                            }
                          }}
                          className="text-xs text-red-500 font-semibold hover:text-red-700"
                        >Remove</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* FORMS SUB-PAGE */}
            {settingsView === 'forms' && (
              <div className="space-y-4 animate-in slide-in-from-right-4 fade-in duration-200">
                <button onClick={() => setSettingsView('main')} className="text-sm font-semibold text-indigo-600 mb-2 flex items-center gap-1">&larr; Back</button>
                <div className="flex justify-between items-end mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Client Forms</h2>
                    <p className="text-xs text-gray-500">{forms.length} form{forms.length === 1 ? '' : 's'}</p>
                  </div>
                  <button
                    onClick={() => {
                      setBuilderName('');
                      setBuilderDescription('');
                      setBuilderFields([{ name: '', label: '', type: 'text', required: false }]);
                      setShowFormBuilder(true);
                    }}
                    className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-semibold"
                  >+ New Form</button>
                </div>
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm divide-y divide-gray-50">
                  {forms.length === 0 && (
                    <div className="p-6 text-center text-gray-400 text-sm">No forms yet. Tap + New Form to create one.</div>
                  )}
                  {forms.map(form => (
                    <div key={form.id} className="p-4 flex justify-between items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-gray-800 truncate">{form.name}</div>
                        <div className="text-xs text-gray-500 truncate">
                          {form.fields.length} field{form.fields.length === 1 ? '' : 's'}
                          {form.description ? ` · ${form.description}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/forms/${form.id}/submissions`);
                              if (!res.ok) throw new Error(`HTTP ${res.status}`);
                              const data = await res.json();
                              setViewSubmissionsData(Array.isArray(data) ? data : []);
                              setViewSubmissionsForm(form);
                            } catch (err) {
                              reportError('Failed to load submissions', err);
                            }
                          }}
                          className="text-xs text-gray-500 font-semibold hover:text-gray-700"
                        >Subs</button>
                        <button
                          onClick={() => {
                            const initial: Record<string, string> = {};
                            for (const f of form.fields) initial[f.name] = '';
                            setSubmissionData(initial);
                            setSelectedForm(form);
                          }}
                          className="text-xs text-indigo-600 font-semibold"
                        >Fill &rarr;</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PIPELINE SUB-PAGE */}
            {settingsView === 'pipeline' && (
              <div className="space-y-4 animate-in slide-in-from-right-4 fade-in duration-200">
                <button onClick={() => setSettingsView('main')} className="text-sm font-semibold text-indigo-600 mb-2 flex items-center gap-1">&larr; Back</button>
                <div className="mb-4">
                  <h2 className="text-xl font-bold text-gray-900">Pipeline Stages</h2>
                  <p className="text-xs text-gray-500">Customize your sales process</p>
                </div>
                
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm divide-y divide-gray-50 mb-4">
                  {stageRows.length === 0 && (
                    <div className="p-4 text-center text-gray-400 text-sm">No stages yet.</div>
                  )}
                  {stageRows.map(row => (
                    <div key={row.id} className="p-4 flex justify-between items-center">
                      <input
                        key={row.name}
                        defaultValue={row.name}
                        onBlur={async (e) => {
                          const next = e.target.value.trim();
                          if (!next || next === row.name) {
                            e.target.value = row.name;
                            return;
                          }
                          try {
                            const res = await fetch(`/api/pipeline-stages/${row.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ name: next }),
                            });
                            if (!res.ok) {
                              const body = await res.json().catch(() => ({}));
                              showToast(body.error ?? `Failed to rename (HTTP ${res.status})`);
                              e.target.value = row.name;
                              return;
                            }
                            showToast(`Stage renamed to "${next}"`);
                            loadStages();
                            loadLeads();
                          } catch (err) {
                            reportError('Failed to rename stage', err);
                            e.target.value = row.name;
                          }
                        }}
                        className="text-sm font-medium text-gray-800 bg-transparent focus:outline-none focus:bg-gray-50 rounded px-1 -mx-1 flex-1"
                      />
                      {stageRows.length > 1 && (
                        <button
                          onClick={() => {
                            if (!user || (user.role !== 'owner' && user.role !== 'admin')) {
                              return showToast('Remove stage is owner/admin only');
                            }
                            (async () => {
                              try {
                                const res = await fetch(`/api/pipeline-stages/${row.id}`, { method: 'DELETE' });
                                if (!res.ok) {
                                  const body = await res.json().catch(() => ({}));
                                  showToast(body.error ?? `Failed to remove stage (HTTP ${res.status})`);
                                  return;
                                }
                                showToast(`Stage "${row.name}" removed`);
                                loadStages();
                              } catch (err) {
                                reportError('Failed to remove stage', err);
                              }
                            })();
                          }}
                          className={`text-xs text-red-500 font-semibold hover:text-red-700 ${user && (user.role !== 'owner' && user.role !== 'admin') ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >Remove</button>
                      )}
                    </div>
                  ))}
                </div>

                <form onSubmit={async (e) => {
                  e.preventDefault();
                  if (!user || (user.role !== 'owner' && user.role !== 'admin')) {
                    return showToast('Add stage is owner/admin only');
                  }
                  const name = newStageName.trim();
                  if (!name) return;
                  try {
                    const res = await fetch('/api/pipeline-stages', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ name }),
                    });
                    if (!res.ok) {
                      const body = await res.json().catch(() => ({}));
                      showToast(body.error ?? `Failed to add stage (HTTP ${res.status})`);
                      return;
                    }
                    setNewStageName('');
                    loadStages();
                    showToast(`Stage "${name}" added`);
                  } catch (err) {
                    reportError('Failed to add stage', err);
                  }
                }} className="flex gap-2">
                  <input required value={newStageName} onChange={(e) => setNewStageName(e.target.value)} placeholder="New stage name..." className="flex-1 border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 text-sm" />
                  <button type="submit" className="bg-indigo-600 text-white px-4 rounded-xl font-semibold text-sm hover:bg-indigo-700">Add</button>
                </form>
              </div>
            )}

            {/* AUTOMATIONS SUB-PAGE */}
            {settingsView === 'automations' && (
              <div className="space-y-4 animate-in slide-in-from-right-4 fade-in duration-200">
                <button onClick={() => setSettingsView('main')} className="text-sm font-semibold text-indigo-600 mb-2 flex items-center gap-1">&larr; Back</button>
                <div className="mb-4">
                  <h2 className="text-xl font-bold text-gray-900">Automations</h2>
                  <p className="text-xs text-gray-500">{automations.filter(a => a.active).length} of {automations.length} active</p>
                </div>
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm divide-y divide-gray-50">
                  {automations.length === 0 && (
                    <div className="p-6 text-center text-gray-400 text-sm">No automations configured.</div>
                  )}
                  {automations.map(auto => (
                    <div key={auto.id} className="p-4 flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-800">{auto.name}</span>
                      <button
                        onClick={async () => {
                          const nextActive = auto.active ? 0 : 1;
                          const prev = automations;
                          setAutomations(prev.map(a => a.id === auto.id ? { ...a, active: nextActive } : a));
                          try {
                            const res = await fetch(`/api/automations/${auto.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ active: nextActive === 1 }),
                            });
                            if (!res.ok) throw new Error(`HTTP ${res.status}`);
                          } catch (err) {
                            reportError('Failed to toggle automation', err);
                            setAutomations(prev);
                          }
                        }}
                        className={`w-11 h-6 rounded-full transition-colors relative ${auto.active ? 'bg-indigo-600' : 'bg-gray-200'}`}
                      >
                        <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${auto.active ? 'left-6' : 'left-1'}`}></div>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}

      </main>

      {/* FAB */}
      <div className="absolute bottom-20 right-4 z-30 flex flex-col items-end gap-2">
        {showFabMenu && (
          <div className="bg-white p-2 rounded-xl shadow-lg border border-gray-100 flex flex-col gap-1 w-40 mb-2">
            <button onClick={() => { setShowLeadModal(true); setShowFabMenu(false); }} className="text-left px-3 py-2 text-sm font-medium hover:bg-gray-50 rounded-lg text-gray-700">New Lead</button>
            <button onClick={() => { setShowContactModal(true); setShowFabMenu(false); }} className="text-left px-3 py-2 text-sm font-medium hover:bg-gray-50 rounded-lg text-gray-700">New Contact</button>
            <button onClick={() => { setShowJobModal(true); setShowFabMenu(false); }} className="text-left px-3 py-2 text-sm font-medium hover:bg-gray-50 rounded-lg text-gray-700">New Job</button>
          </div>
        )}
        <button 
          onClick={() => setShowFabMenu(!showFabMenu)}
          className="w-14 h-14 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-lg flex items-center justify-center transition-transform active:scale-95"
        >
          {showFabMenu ? <X size={24} /> : <Plus size={24} />}
        </button>
      </div>

      {/* GLOBAL DETAIL DRAWER */}
      {selectedLead && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setSelectedLead(null)}>
          <div className="bg-white rounded-t-2xl h-[85%] flex flex-col shadow-2xl animate-slide-up" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div className="p-5 border-b border-gray-100 flex justify-between items-start">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 leading-tight">{selectedLead.company}</h2>
                <p className="text-gray-500 mt-1">{selectedLead.contact}</p>
              </div>
              <button onClick={() => setSelectedLead(null)} className="p-2 bg-gray-100 rounded-full text-gray-600">
                <X size={20} />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="flex border-b border-gray-100 px-2">
              {['details', 'activity', 'jobs'].map(tab => (
                <button 
                  key={tab}
                  onClick={() => {
                    setDrawerTab(tab as 'details' | 'activity' | 'jobs');
                    if (tab === 'activity' && selectedLead) {
                      setActivities([]);
                      setShowAddNote(false);
                      setNoteText('');
                      loadActivities('lead', selectedLead.id);
                    }
                  }}
                  className={`flex-1 py-3 text-sm font-semibold capitalize border-b-2 transition ${drawerTab === tab ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'}`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-5 bg-gray-50">
              {drawerTab === 'details' && (
                <div className="space-y-4">
                  <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
                    <div className="p-2 bg-green-100 text-green-700 rounded-lg"><DollarSign size={20} /></div>
                    <div className="flex-1">
                      <div className="text-xs text-gray-500 uppercase font-semibold mb-0.5">Deal Value</div>
                      <input
                        value={selectedLead.value || ''}
                        onChange={(e) => setSelectedLead({ ...selectedLead, value: e.target.value })}
                        onBlur={(e) => patchLeadField('value', e.target.value)}
                        placeholder="$5,000"
                        className="w-full font-mono font-bold text-gray-900 bg-transparent focus:outline-none focus:bg-gray-50 rounded px-1 -mx-1"
                      />
                    </div>
                  </div>
                  
                  <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-gray-50">
                      <label className="block text-xs text-gray-500 uppercase font-semibold mb-1">Company</label>
                      <input
                        value={selectedLead.company || ''}
                        onChange={(e) => setSelectedLead({ ...selectedLead, company: e.target.value })}
                        onBlur={(e) => patchLeadField('company', e.target.value)}
                        className="w-full font-semibold text-gray-900 bg-transparent focus:outline-none focus:bg-gray-50 rounded px-1 -mx-1"
                      />
                    </div>
                    <div className="p-4 border-b border-gray-50">
                      <label className="block text-xs text-gray-500 uppercase font-semibold mb-1">Contact Name</label>
                      <input
                        value={selectedLead.contact || ''}
                        onChange={(e) => setSelectedLead({ ...selectedLead, contact: e.target.value })}
                        onBlur={(e) => patchLeadField('contact', e.target.value)}
                        className="w-full text-gray-700 font-medium bg-transparent focus:outline-none focus:bg-gray-50 rounded px-1 -mx-1"
                      />
                    </div>
                    <div className="p-4">
                      <label className="block text-xs text-gray-500 uppercase font-semibold mb-1">Location</label>
                      <input
                        value={selectedLead.location || ''}
                        onChange={(e) => setSelectedLead({ ...selectedLead, location: e.target.value })}
                        onBlur={(e) => patchLeadField('location', e.target.value)}
                        placeholder="City, State"
                        className="w-full text-gray-700 font-medium bg-transparent focus:outline-none focus:bg-gray-50 rounded px-1 -mx-1"
                      />
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">Description</h4>
                    <textarea
                      value={selectedLead.description || ''}
                      onChange={(e) => setSelectedLead({ ...selectedLead, description: e.target.value })}
                      onBlur={(e) => patchLeadField('description', e.target.value)}
                      placeholder="Details about the lead..."
                      className="w-full text-gray-600 text-sm leading-relaxed bg-transparent focus:outline-none focus:bg-gray-50 rounded resize-none h-20 px-1 -mx-1"
                    />
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">Contact</h4>
                    {selectedLead.contact_id ? (
                      (() => {
                        const linked = contacts.find(c => c.id === selectedLead.contact_id);
                        return linked ? (
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="font-semibold text-gray-900 text-sm">
                                {linked.first_name}{linked.last_name ? ` ${linked.last_name}` : ''}
                              </div>
                              <div className="text-xs text-gray-500">{linked.company ?? linked.email ?? '—'}</div>
                            </div>
                            <button
                              onClick={() => { setSelectedLead(null); setSelectedContact(linked); setContactDrawerTab('details'); setShowAddNote(false); setNoteText(''); }}
                              className="px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-lg hover:bg-indigo-100"
                            >View</button>
                          </div>
                        ) : (
                          <div className="text-xs text-gray-400">Linked contact not loaded.</div>
                        );
                      })()
                    ) : (
                      <>
                        <p className="text-xs text-gray-500 mb-3">This lead has a free-text contact name only. Convert to a real contact record?</p>
                        <button
                          onClick={async () => {
                            if (!selectedLead) return;
                            const parts = selectedLead.contact.trim().split(/\s+/);
                            const first_name = parts[0] || 'Unknown';
                            const last_name = parts.length > 1 ? parts.slice(1).join(' ') : null;
                            try {
                              const cRes = await fetch('/api/contacts', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ first_name, last_name, company: selectedLead.company }),
                              });
                              if (!cRes.ok) throw new Error(`contact HTTP ${cRes.status}`);
                              const newContact = await cRes.json();
                              setContacts([newContact, ...contacts]);

                              const lRes = await fetch(`/api/leads/${selectedLead.id}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ contact_id: newContact.id }),
                              });
                              if (!lRes.ok) throw new Error(`lead HTTP ${lRes.status}`);

                              const updatedLead = { ...selectedLead, contact_id: newContact.id };
                              setLeads(leads.map(l => l.id === selectedLead.id ? updatedLead : l));
                              setSelectedLead(updatedLead);
                              showToast('Contact created and linked');
                            } catch (err) {
                              reportError('Failed to create contact', err);
                            }
                          }}
                          className="w-full py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700"
                        >Create contact from this lead</button>
                      </>
                    )}
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">Status</h4>
                    <select
                      value={selectedLead.status}
                      onChange={async (e) => {
                        const next = e.target.value;
                        const prev = selectedLead;
                        setSelectedLead({ ...prev, status: next });
                        setLeads(leads.map(l => l.id === prev.id ? { ...l, status: next } : l));
                        try {
                          const res = await fetch(`/api/leads/${prev.id}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ status: next }),
                          });
                          if (!res.ok) throw new Error(`HTTP ${res.status}`);
                        } catch (err) {
                          reportError('Failed to update lead status', err);
                          setSelectedLead(prev);
                          setLeads(leads.map(l => l.id === prev.id ? prev : l));
                        }
                      }}
                      className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white text-sm"
                    >
                      {stages.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>

                  <button onClick={async () => {
                    if (!selectedLead) return;
                    try {
                      const res = await fetch(`/api/leads/${selectedLead.id}`, { method: 'DELETE' });
                      if (!res.ok) throw new Error(`HTTP ${res.status}`);
                      setLeads(leads.filter(l => l.id !== selectedLead.id));
                      setSelectedLead(null);
                    } catch (err) {
                      reportError('Failed to delete lead', err);
                    }
                  }} className="w-full py-3 bg-white border border-red-200 text-red-600 font-semibold rounded-xl flex items-center justify-center gap-2 hover:bg-red-50 transition">
                    <Trash2 size={18} /> Delete Lead
                  </button>
                </div>
              )}

              {drawerTab === 'activity' && (
                <div className="space-y-4">
                  {showAddNote ? (
                    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 space-y-2">
                      <textarea
                        value={noteText}
                        onChange={e => setNoteText(e.target.value)}
                        placeholder="What happened?"
                        className="w-full border border-gray-200 rounded-lg p-2 text-sm h-20 resize-none focus:outline-none focus:border-indigo-500"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setShowAddNote(false); setNoteText(''); }}
                          className="flex-1 py-2 bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg"
                        >Cancel</button>
                        <button
                          onClick={async () => {
                            if (!noteText.trim() || !selectedLead) return;
                            try {
                              const res = await fetch('/api/activities', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ subject_type: 'lead', subject_id: selectedLead.id, type: 'note', body: noteText.trim() }),
                              });
                              if (!res.ok) throw new Error(`HTTP ${res.status}`);
                              const created = await res.json();
                              setActivities([created, ...activities]);
                              setNoteText('');
                              setShowAddNote(false);
                            } catch (err) {
                              reportError('Failed to save note', err);
                            }
                          }}
                          className="flex-1 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700"
                        >Save Note</button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setShowAddNote(true)}
                      className="w-full py-3 bg-indigo-50 text-indigo-700 font-semibold rounded-xl border border-indigo-100 mb-4"
                    >
                      + Add Note
                    </button>
                  )}

                  {activities.length === 0 ? (
                    <div className="text-center py-8 text-gray-400 text-sm">No activity yet.</div>
                  ) : (
                    <div className="relative border-l-2 border-gray-200 ml-3 space-y-6 pb-4">
                      {activities.map(a => (
                        <div key={a.id} className="relative pl-6">
                          <div className="absolute -left-[9px] top-1 w-4 h-4 bg-indigo-600 border-4 border-white rounded-full"></div>
                          <div className="text-xs text-gray-400 font-medium mb-1">
                            {a.occurred_at}{a.user_name ? ` • ${a.user_name}` : ''}
                          </div>
                          <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm text-sm text-gray-700">
                            {a.body ?? <em className="text-gray-400">{a.type}</em>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'jobs' && (
                <div className="space-y-4">
                  <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="font-bold text-gray-900 text-sm">Initial Site Visit</h4>
                      <span className="text-xs font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded">Pending</span>
                    </div>
                    <p className="text-xs text-gray-500 mb-3">Assigned to: You</p>
                    <div className="flex items-center gap-2 text-xs font-medium text-gray-700">
                      <input type="checkbox" className="rounded text-indigo-600 w-4 h-4" />
                      Mark as complete
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE LEAD MODAL */}
      {showLeadModal && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setShowLeadModal(false)}>
          <div className="bg-white rounded-t-2xl p-5 h-[85%] overflow-y-auto flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-gray-900">New Lead</h2>
              <button onClick={() => setShowLeadModal(false)} className="p-2 bg-gray-100 rounded-full text-gray-600"><X size={20} /></button>
            </div>
            
            <form className="flex flex-col gap-4 flex-1" onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await fetch('/api/leads', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(formData),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const created = await res.json();
                setLeads([created, ...leads]);
                setShowLeadModal(false);
                setFormData({ company: '', contact: '', location: '', value: '', status: 'New Lead', description: '', contact_id: null });
              } catch (err) {
                reportError('Failed to create lead', err);
              }
            }}>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Company</label>
                <input required value={formData.company} onChange={e => setFormData({...formData, company: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="e.g. Acme Corp" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Contact Name</label>
                <input required value={formData.contact} onChange={e => setFormData({...formData, contact: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="e.g. John Doe" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">
                  Link to Existing Contact <span className="text-gray-400 normal-case font-normal">(optional)</span>
                </label>
                <select
                  value={formData.contact_id ?? ''}
                  onChange={e => setFormData({...formData, contact_id: e.target.value ? Number(e.target.value) : null })}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                >
                  <option value="">— None —</option>
                  {contacts.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.first_name}{c.last_name ? ` ${c.last_name}` : ''}{c.company ? ` · ${c.company}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Location</label>
                  <input value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="City, State" />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Value</label>
                  <input value={formData.value} onChange={e => setFormData({...formData, value: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="$5,000" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Description</label>
                <textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 h-24 resize-none focus:outline-none focus:border-indigo-500" placeholder="Details about the lead..." />
              </div>
              <div className="mt-auto pt-4 pb-safe">
                <button type="submit" className="w-full bg-indigo-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-indigo-700">Save Lead</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* JOB DETAIL DRAWER */}
      {selectedJob && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setSelectedJob(null)}>
          <div className="bg-white rounded-t-2xl h-[85%] flex flex-col shadow-2xl animate-slide-up" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-start">
              <div>
                <h2 className="text-xl font-bold text-gray-900 leading-tight">{selectedJob.title}</h2>
                <p className="text-gray-500 mt-1 text-sm">{selectedJob.client}</p>
              </div>
              <button onClick={() => setSelectedJob(null)} className="p-2 bg-gray-100 rounded-full text-gray-600">
                <X size={20} />
              </button>
            </div>

            <div className="flex border-b border-gray-100 px-2">
              {(['details', 'activity'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => {
                    setJobDrawerTab(tab);
                    if (tab === 'activity' && selectedJob) {
                      setActivities([]);
                      setShowAddNote(false);
                      setNoteText('');
                      loadActivities('job', selectedJob.id);
                    }
                  }}
                  className={`flex-1 py-3 text-sm font-semibold capitalize border-b-2 transition ${jobDrawerTab === tab ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'}`}
                >
                  {tab}
                </button>
              ))}
            </div>
            
            {jobDrawerTab === 'details' && (
            <div className="flex-1 overflow-y-auto p-5 bg-gray-50 space-y-4">
              <div className="flex gap-2">
                 <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-3 py-1 rounded-full border border-indigo-100">
                   {selectedJob.type} {selectedJob.type === 'Recurring' && selectedJob.interval && selectedJob.frequency ? `• Every ${selectedJob.interval} ${selectedJob.frequency}` : ''}
                 </span>
                 <span className="bg-gray-100 text-gray-600 text-xs font-semibold px-3 py-1 rounded-full">{selectedJob.status}</span>
              </div>

              <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-gray-50 bg-gray-50/50">
                  <h4 className="font-semibold text-gray-800 text-sm">Task Checklist</h4>
                </div>
                <div className="divide-y divide-gray-50">
                  {selectedJob.tasks.map(task => (
                    <div key={task.id} className="p-4 flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={async (e) => {
                          const completed = e.target.checked;
                          try {
                            const res = await fetch(`/api/jobs/${selectedJob.id}/tasks/${task.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ completed }),
                            });
                            if (!res.ok) throw new Error(`HTTP ${res.status}`);
                            const updatedTasks = selectedJob.tasks.map(t => t.id === task.id ? { ...t, completed } : t);
                            const updatedJob = { ...selectedJob, tasks: updatedTasks };
                            setJobs(jobs.map(j => j.id === selectedJob.id ? updatedJob : j));
                            setSelectedJob(updatedJob);
                          } catch (err) {
                            reportError('Failed to toggle task', err);
                          }
                        }}
                        className="w-5 h-5 rounded text-indigo-600 border-gray-300 focus:ring-indigo-500"
                      />
                      <span className={`text-sm ${task.completed ? 'line-through text-gray-400' : 'text-gray-700 font-medium'}`}>
                        {task.title}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={async () => {
                  const next = selectedJob.status === 'Pending' ? 'In Progress'
                    : selectedJob.status === 'In Progress' ? 'Completed'
                    : 'Pending';
                  const nextProgress = next === 'Completed' ? 100 : next === 'In Progress' ? 50 : 0;
                  try {
                    const res = await fetch(`/api/jobs/${selectedJob.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: next, progress: nextProgress }),
                    });
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    const data = await res.json();
                    const updated = { ...selectedJob, status: next as Job['status'], progress: nextProgress };
                    setJobs(jobs.map(j => j.id === selectedJob.id ? updated : j));
                    setSelectedJob(updated);
                    if (data.spawnedJobId) {
                      showToast('Recurring — next occurrence created');
                      loadJobs();
                    }
                  } catch (err) {
                    reportError('Failed to update job status', err);
                  }
                }}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl shadow-sm transition"
              >
                Update Job Status
              </button>

              <button
                onClick={async () => {
                  if (!selectedJob) return;
                  try {
                    const res = await fetch(`/api/jobs/${selectedJob.id}`, { method: 'DELETE' });
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    setJobs(jobs.filter(j => j.id !== selectedJob.id));
                    setSelectedJob(null);
                    showToast('Job deleted');
                  } catch (err) {
                    reportError('Failed to delete job', err);
                  }
                }}
                className="w-full py-3 bg-white border border-red-200 text-red-600 font-semibold rounded-xl flex items-center justify-center gap-2 hover:bg-red-50 transition"
              >
                <Trash2 size={18} /> Delete Job
              </button>
            </div>
            )}
            {jobDrawerTab === 'activity' && (
              <div className="flex-1 overflow-y-auto p-5 bg-gray-50">
                {showAddNote ? (
                  <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 space-y-2">
                    <textarea
                      value={noteText}
                      onChange={e => setNoteText(e.target.value)}
                      placeholder="What happened?"
                      className="w-full border border-gray-200 rounded-lg p-2 text-sm h-20 resize-none focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => { setShowAddNote(false); setNoteText(''); }}
                        className="flex-1 py-2 bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg"
                      >Cancel</button>
                      <button
                        onClick={async () => {
                          if (!noteText.trim() || !selectedJob) return;
                          try {
                            const res = await fetch('/api/activities', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ subject_type: 'job', subject_id: selectedJob.id, type: 'note', body: noteText.trim() }),
                            });
                            if (!res.ok) throw new Error(`HTTP ${res.status}`);
                            const created = await res.json();
                            setActivities([created, ...activities]);
                            setNoteText('');
                            setShowAddNote(false);
                          } catch (err) {
                            reportError('Failed to save note', err);
                          }
                        }}
                        className="flex-1 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700"
                      >Save Note</button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowAddNote(true)}
                    className="w-full py-3 bg-indigo-50 text-indigo-700 font-semibold rounded-xl border border-indigo-100 mb-4"
                  >
                    + Add Note
                  </button>
                )}

                {activities.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 text-sm">No activity yet.</div>
                ) : (
                  <div className="relative border-l-2 border-gray-200 ml-3 space-y-6 pb-4">
                    {activities.map(a => (
                      <div key={a.id} className="relative pl-6">
                        <div className="absolute -left-[9px] top-1 w-4 h-4 bg-indigo-600 border-4 border-white rounded-full"></div>
                        <div className="text-xs text-gray-400 font-medium mb-1">
                          {a.occurred_at}{a.user_name ? ` • ${a.user_name}` : ''}
                        </div>
                        <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm text-sm text-gray-700">
                          {a.body ?? <em className="text-gray-400">{a.type}</em>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONTACT DETAIL DRAWER */}
      {selectedContact && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setSelectedContact(null)}>
          <div className="bg-white rounded-t-2xl h-[85%] flex flex-col shadow-2xl animate-slide-up" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-start">
              <div>
                <h2 className="text-xl font-bold text-gray-900 leading-tight">
                  {selectedContact.first_name}{selectedContact.last_name ? ` ${selectedContact.last_name}` : ''}
                </h2>
                <p className="text-gray-500 mt-1 text-sm">{selectedContact.company ?? 'No company'}</p>
              </div>
              <button onClick={() => setSelectedContact(null)} className="p-2 bg-gray-100 rounded-full text-gray-600">
                <X size={20} />
              </button>
            </div>

            <div className="flex border-b border-gray-100 px-2">
              {(['details', 'activity'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => {
                    setContactDrawerTab(tab);
                    if (tab === 'activity' && selectedContact) {
                      setActivities([]);
                      setShowAddNote(false);
                      setNoteText('');
                      loadActivities('contact', selectedContact.id);
                    }
                  }}
                  className={`flex-1 py-3 text-sm font-semibold capitalize border-b-2 transition ${contactDrawerTab === tab ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'}`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {contactDrawerTab === 'details' && (
              <div className="flex-1 overflow-y-auto p-5 bg-gray-50 space-y-4">
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                  {selectedContact.email && (
                    <div className="p-4 border-b border-gray-50 flex items-center gap-3">
                      <Mail size={18} className="text-gray-400" />
                      <span className="text-gray-700 font-medium">{selectedContact.email}</span>
                    </div>
                  )}
                  {selectedContact.phone && (
                    <div className="p-4 border-b border-gray-50 flex items-center gap-3">
                      <Phone size={18} className="text-gray-400" />
                      <span className="text-gray-700 font-medium">{selectedContact.phone}</span>
                    </div>
                  )}
                  {selectedContact.company && (
                    <div className="p-4 border-b border-gray-50 flex items-center gap-3">
                      <Users size={18} className="text-gray-400" />
                      <span className="text-gray-700 font-medium">{selectedContact.company}</span>
                    </div>
                  )}
                  {selectedContact.address && (
                    <div className="p-4 flex items-center gap-3">
                      <MapPin size={18} className="text-gray-400" />
                      <span className="text-gray-700 font-medium">{selectedContact.address}</span>
                    </div>
                  )}
                  {!selectedContact.email && !selectedContact.phone && !selectedContact.company && !selectedContact.address && (
                    <div className="p-6 text-center text-gray-400 text-sm">No details on file.</div>
                  )}
                </div>

                <button
                  onClick={async () => {
                    if (!selectedContact) return;
                    try {
                      const res = await fetch(`/api/contacts/${selectedContact.id}`, { method: 'DELETE' });
                      if (!res.ok) throw new Error(`HTTP ${res.status}`);
                      setContacts(contacts.filter(c => c.id !== selectedContact.id));
                      setSelectedContact(null);
                      showToast('Contact deleted');
                    } catch (err) {
                      reportError('Failed to delete contact', err);
                    }
                  }}
                  className="w-full py-3 bg-white border border-red-200 text-red-600 font-semibold rounded-xl flex items-center justify-center gap-2 hover:bg-red-50 transition"
                >
                  <Trash2 size={18} /> Delete Contact
                </button>
              </div>
            )}

            {contactDrawerTab === 'activity' && (
              <div className="flex-1 overflow-y-auto p-5 bg-gray-50">
                {showAddNote ? (
                  <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 space-y-2">
                    <textarea
                      value={noteText}
                      onChange={e => setNoteText(e.target.value)}
                      placeholder="What happened?"
                      className="w-full border border-gray-200 rounded-lg p-2 text-sm h-20 resize-none focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => { setShowAddNote(false); setNoteText(''); }}
                        className="flex-1 py-2 bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg"
                      >Cancel</button>
                      <button
                        onClick={async () => {
                          if (!noteText.trim() || !selectedContact) return;
                          try {
                            const res = await fetch('/api/activities', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ subject_type: 'contact', subject_id: selectedContact.id, type: 'note', body: noteText.trim() }),
                            });
                            if (!res.ok) throw new Error(`HTTP ${res.status}`);
                            const created = await res.json();
                            setActivities([created, ...activities]);
                            setNoteText('');
                            setShowAddNote(false);
                          } catch (err) {
                            reportError('Failed to save note', err);
                          }
                        }}
                        className="flex-1 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700"
                      >Save Note</button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowAddNote(true)}
                    className="w-full py-3 bg-indigo-50 text-indigo-700 font-semibold rounded-xl border border-indigo-100 mb-4"
                  >
                    + Add Note
                  </button>
                )}

                {activities.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 text-sm">No activity yet.</div>
                ) : (
                  <div className="relative border-l-2 border-gray-200 ml-3 space-y-6 pb-4">
                    {activities.map(a => (
                      <div key={a.id} className="relative pl-6">
                        <div className="absolute -left-[9px] top-1 w-4 h-4 bg-indigo-600 border-4 border-white rounded-full"></div>
                        <div className="text-xs text-gray-400 font-medium mb-1">
                          {a.occurred_at}{a.user_name ? ` • ${a.user_name}` : ''}
                        </div>
                        <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm text-sm text-gray-700">
                          {a.body ?? <em className="text-gray-400">{a.type}</em>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE CONTACT MODAL */}
      {showContactModal && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setShowContactModal(false)}>
          <div className="bg-white rounded-t-2xl p-5 h-[80%] overflow-y-auto flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-gray-900">New Contact</h2>
              <button onClick={() => setShowContactModal(false)} className="p-2 bg-gray-100 rounded-full text-gray-600"><X size={20} /></button>
            </div>
            <form className="flex flex-col gap-4 flex-1" onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await fetch('/api/contacts', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    first_name: contactData.first_name,
                    last_name: contactData.last_name || null,
                    email: contactData.email || null,
                    phone: contactData.phone || null,
                    company: contactData.company || null,
                    address: contactData.address || null,
                  }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const created = await res.json();
                setContacts([created, ...contacts]);
                setShowContactModal(false);
                setContactData({ first_name: '', last_name: '', company: '', email: '', phone: '', address: '' });
                showToast('Contact saved');
              } catch (err) {
                reportError('Failed to create contact', err);
              }
            }}>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">First Name</label>
                  <input required value={contactData.first_name} onChange={e => setContactData({...contactData, first_name: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="Jane" />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Last Name</label>
                  <input value={contactData.last_name} onChange={e => setContactData({...contactData, last_name: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="Doe" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Company</label>
                <input value={contactData.company} onChange={e => setContactData({...contactData, company: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="e.g. Acme Corp" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Email</label>
                <input type="email" value={contactData.email} onChange={e => setContactData({...contactData, email: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="jane@example.com" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Phone</label>
                <input type="tel" value={contactData.phone} onChange={e => setContactData({...contactData, phone: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="+1 (555) 000-0000" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Address</label>
                <input value={contactData.address} onChange={e => setContactData({...contactData, address: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="123 Main St, City, ST" />
              </div>
              <div className="mt-auto pt-4 pb-safe">
                <button type="submit" className="w-full bg-indigo-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-indigo-700">Save Contact</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE JOB MODAL */}
      {showJobModal && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setShowJobModal(false)}>
          <div className="bg-white rounded-t-2xl p-5 h-[80%] overflow-y-auto flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-gray-900">New Job</h2>
              <button onClick={() => setShowJobModal(false)} className="p-2 bg-gray-100 rounded-full text-gray-600"><X size={20} /></button>
            </div>
            <form className="flex flex-col gap-4 flex-1" onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await fetch('/api/jobs', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: jobData.title,
                    client: jobData.client,
                    type: jobData.type,
                    frequency: jobData.type === 'Recurring' ? jobData.frequency : null,
                    interval: jobData.type === 'Recurring' ? jobData.interval : null,
                  }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const created = await res.json();
                setJobs([created, ...jobs]);
                setShowJobModal(false);
                setJobData({ title: '', client: '', type: 'One-time', frequency: 'Weeks', interval: 1 });
              } catch (err) {
                reportError('Failed to create job', err);
              }
            }}>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Job Title</label>
                <input required value={jobData.title} onChange={e => setJobData({...jobData, title: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="e.g. Deep Clean - Office" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Client / Company</label>
                <input required value={jobData.client} onChange={e => setJobData({...jobData, client: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="e.g. Sparkle Cleaning Co." />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Job Type</label>
                <select value={jobData.type} onChange={e => setJobData({...jobData, type: e.target.value as 'One-time' | 'Recurring'})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white">
                  <option value="One-time">One-time</option>
                  <option value="Recurring">Recurring</option>
                </select>
              </div>
              {jobData.type === 'Recurring' && (
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Every</label>
                    <input type="number" min="1" required value={jobData.interval} onChange={e => setJobData({...jobData, interval: parseInt(e.target.value) || 1})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Frequency</label>
                    <select value={jobData.frequency} onChange={e => setJobData({...jobData, frequency: e.target.value})} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white">
                      <option value="Days">Days</option>
                      <option value="Weeks">Weeks</option>
                      <option value="Months">Months</option>
                    </select>
                  </div>
                </div>
              )}
              <div className="mt-auto pt-4 pb-safe">
                <button type="submit" className="w-full bg-indigo-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-indigo-700">Create Job</button>
              </div>
            </form>
          </div>
        </div>
      )}

            {/* FORM BUILDER MODAL */}
      {showFormBuilder && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setShowFormBuilder(false)}>
          <div className="bg-white rounded-t-2xl p-5 h-[90%] overflow-y-auto flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-gray-900">New Form</h2>
              <button onClick={() => setShowFormBuilder(false)} className="p-2 bg-gray-100 rounded-full text-gray-600"><X size={20} /></button>
            </div>
            <form className="flex flex-col gap-4 flex-1" onSubmit={async (e) => {
              e.preventDefault();
              const cleanFields = builderFields
                .map(f => {
                  const base: FormField = {
                    name: f.name.trim(),
                    label: f.label.trim(),
                    type: f.type,
                    required: !!f.required,
                  };
                  if (f.type === 'select' && f.options) {
                    base.options = f.options.map(o => o.trim()).filter(Boolean);
                  }
                  return base;
                })
                .filter(f => f.name && f.label);
              if (cleanFields.length === 0) {
                showToast('Add at least one field with name and label');
                return;
              }
              try {
                const res = await fetch('/api/forms', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ name: builderName, description: builderDescription || null, fields: cleanFields }),
                });
                if (!res.ok) {
                  const b = await res.json().catch(() => ({}));
                  showToast(b.error ?? `Failed to create form (HTTP ${res.status})`);
                  return;
                }
                const created = await res.json();
                setForms([created, ...forms]);
                setShowFormBuilder(false);
                showToast('Form created');
              } catch (err) {
                reportError('Failed to create form', err);
              }
            }}>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Form Name</label>
                <input required value={builderName} onChange={e => setBuilderName(e.target.value)} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="e.g. New Client Intake" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Description <span className="text-gray-400 normal-case font-normal">(optional)</span></label>
                <input value={builderDescription} onChange={e => setBuilderDescription(e.target.value)} className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500" placeholder="Short note for users" />
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs font-semibold text-gray-500 uppercase">Fields</label>
                  <button type="button" onClick={() => setBuilderFields([...builderFields, { name: '', label: '', type: 'text', required: false }])} className="text-xs text-indigo-600 font-semibold">+ Add field</button>
                </div>
                <div className="space-y-3">
                  {builderFields.length === 0 && (
                    <div className="text-xs text-gray-400 text-center py-3 border border-dashed border-gray-200 rounded-xl">No fields yet. Tap + Add field.</div>
                  )}
                  {builderFields.map((f, idx) => (
                    <div key={idx} className="bg-gray-50 rounded-xl p-3 space-y-2 border border-gray-100">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-semibold text-gray-500">Field #{idx + 1}</span>
                        <button type="button" onClick={() => setBuilderFields(builderFields.filter((_, i) => i !== idx))} className="text-xs text-red-500 font-semibold">Remove</button>
                      </div>
                      <div className="flex gap-2">
                        <input value={f.name} onChange={e => { const next = [...builderFields]; next[idx] = { ...f, name: e.target.value }; setBuilderFields(next); }} placeholder="name (e.g. company)" className="flex-1 border border-gray-200 rounded-lg p-2 text-sm bg-white" />
                        <input value={f.label} onChange={e => { const next = [...builderFields]; next[idx] = { ...f, label: e.target.value }; setBuilderFields(next); }} placeholder="Label" className="flex-1 border border-gray-200 rounded-lg p-2 text-sm bg-white" />
                      </div>
                      <div className="flex gap-2 items-center">
                        <select value={f.type} onChange={e => { const next = [...builderFields]; next[idx] = { ...f, type: e.target.value as FormField['type'] }; setBuilderFields(next); }} className="flex-1 border border-gray-200 rounded-lg p-2 text-sm bg-white">
                          <option value="text">Text</option>
                          <option value="textarea">Long text</option>
                          <option value="number">Number</option>
                          <option value="select">Dropdown</option>
                        </select>
                        <label className="flex items-center gap-1 text-xs text-gray-600">
                          <input type="checkbox" checked={!!f.required} onChange={e => { const next = [...builderFields]; next[idx] = { ...f, required: e.target.checked }; setBuilderFields(next); }} />
                          Required
                        </label>
                      </div>
                      {f.type === 'select' && (
                        <input value={(f.options ?? []).join(', ')} onChange={e => { const next = [...builderFields]; next[idx] = { ...f, options: e.target.value.split(',').map(s => s.trim()) }; setBuilderFields(next); }} placeholder="Options, comma-separated" className="w-full border border-gray-200 rounded-lg p-2 text-sm bg-white" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-auto pt-4 pb-safe">
                <button type="submit" className="w-full bg-indigo-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-indigo-700">Create Form</button>
              </div>
            </form>
          </div>
        </div>
      )}

            {/* FILL FORM MODAL */}
      {selectedForm && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setSelectedForm(null)}>
          <div className="bg-white rounded-t-2xl p-5 h-[85%] overflow-y-auto flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-gray-900 truncate">{selectedForm.name}</h2>
                {selectedForm.description && (
                  <p className="text-xs text-gray-500 mt-0.5 truncate">{selectedForm.description}</p>
                )}
              </div>
              <button onClick={() => setSelectedForm(null)} className="p-2 bg-gray-100 rounded-full text-gray-600 flex-shrink-0"><X size={20} /></button>
            </div>
            <form className="flex flex-col gap-4 flex-1" onSubmit={async (e) => {
              e.preventDefault();
              if (!selectedForm || submissionBusy) return;
              setSubmissionBusy(true);
              try {
                const res = await fetch(`/api/forms/${selectedForm.id}/submit`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ data: submissionData }),
                });
                if (!res.ok) {
                  const b = await res.json().catch(() => ({}));
                  showToast(b.error ?? `Failed to submit (HTTP ${res.status})`);
                  return;
                }
                const result = await res.json();
                if (result.lead_id) {
                  showToast(`Submitted · lead #${result.lead_id} created`);
                  loadLeads();
                } else {
                  showToast('Submitted');
                }
                setSelectedForm(null);
                setSubmissionData({});
              } catch (err) {
                reportError('Failed to submit form', err);
              } finally {
                setSubmissionBusy(false);
              }
            }}>
              {selectedForm.fields.map(field => (
                <div key={field.name}>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">
                    {field.label}
                    {field.required && <span className="text-red-500 ml-0.5">*</span>}
                  </label>
                  {field.type === 'textarea' ? (
                    <textarea
                      required={!!field.required}
                      value={submissionData[field.name] ?? ''}
                      onChange={e => setSubmissionData({ ...submissionData, [field.name]: e.target.value })}
                      rows={3}
                      className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 resize-none"
                    />
                  ) : field.type === 'select' ? (
                    <select
                      required={!!field.required}
                      value={submissionData[field.name] ?? ''}
                      onChange={e => setSubmissionData({ ...submissionData, [field.name]: e.target.value })}
                      className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                    >
                      <option value="">— Select —</option>
                      {(field.options ?? []).map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : field.type === 'number' ? (
                    <input
                      type="number"
                      required={!!field.required}
                      value={submissionData[field.name] ?? ''}
                      onChange={e => setSubmissionData({ ...submissionData, [field.name]: e.target.value })}
                      className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500"
                    />
                  ) : (
                    <input
                      type="text"
                      required={!!field.required}
                      value={submissionData[field.name] ?? ''}
                      onChange={e => setSubmissionData({ ...submissionData, [field.name]: e.target.value })}
                      className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500"
                    />
                  )}
                </div>
              ))}
              <div className="mt-auto pt-4 pb-safe">
                <button
                  type="submit"
                  disabled={submissionBusy}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold py-4 rounded-xl shadow-lg transition"
                >
                  {submissionBusy ? 'Submitting…' : 'Submit Form'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUBMISSIONS VIEWER */}
      {viewSubmissionsForm && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setViewSubmissionsForm(null)}>
          <div className="bg-white rounded-t-2xl p-5 h-[85%] overflow-y-auto flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-gray-900 truncate">Submissions</h2>
                <p className="text-xs text-gray-500 truncate">{viewSubmissionsForm.name}</p>
              </div>
              <button onClick={() => setViewSubmissionsForm(null)} className="p-2 bg-gray-100 rounded-full text-gray-600 flex-shrink-0"><X size={20} /></button>
            </div>

            {viewSubmissionsData.length === 0 ? (
              <div className="text-center py-12 text-gray-400 text-sm">
                No submissions yet. Tap Fill → on the form list to create one.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs text-gray-400">{viewSubmissionsData.length} submission{viewSubmissionsData.length === 1 ? '' : 's'}</div>
                {viewSubmissionsData.map(sub => (
                  <div key={sub.id} className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                    <div className="flex justify-between items-start mb-2 gap-2">
                      <div className="text-xs text-gray-400 truncate">
                        {sub.created_at}
                        {sub.submitted_by && <span className="ml-1">· {sub.submitted_by}</span>}
                      </div>
                      {sub.lead_id && (
                        <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded uppercase tracking-wider flex-shrink-0">
                          Lead #{sub.lead_id}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {viewSubmissionsForm.fields.map(f => {
                        const v = sub.data[f.name];
                        if (v === undefined || v === null || v === '') return null;
                        return (
                          <div key={f.name} className="text-sm">
                            <span className="text-gray-500">{f.label}: </span>
                            <span className="text-gray-800 font-medium">{String(v)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CUSTOM FIELD MODAL */}
      {fieldModal && (
        <div className="absolute inset-0 bg-black/40 z-50 flex flex-col justify-end" onClick={() => setFieldModal(null)}>
          <div className="bg-white rounded-t-2xl p-5 flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-gray-900">{fieldModal.id ? 'Edit Field' : 'New Field'}</h2>
              <button onClick={() => setFieldModal(null)} className="p-2 bg-gray-100 rounded-full text-gray-600"><X size={20} /></button>
            </div>
            <form className="flex flex-col gap-4" onSubmit={async (e) => {
              e.preventDefault();
              if (fieldModalBusy) return;
              setFieldModalBusy(true);
              try {
                const isEdit = fieldModal.id !== null;
                const url = isEdit ? `/api/custom-fields/${fieldModal.id}` : '/api/custom-fields';
                const res = await fetch(url, {
                  method: isEdit ? 'PATCH' : 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ name: fieldModal.name, type: fieldModal.type }),
                });
                if (!res.ok) {
                  const b = await res.json().catch(() => ({}));
                  showToast(b.error ?? `Failed to save (HTTP ${res.status})`);
                  return;
                }
                if (isEdit) {
                  setCustomFields(customFields.map(f => f.id === fieldModal.id ? { ...f, name: fieldModal.name, type: fieldModal.type } : f));
                  showToast('Field updated');
                } else {
                  const created = await res.json();
                  setCustomFields([...customFields, created]);
                  showToast('Field added');
                }
                setFieldModal(null);
              } catch (err) {
                reportError('Failed to save field', err);
              } finally {
                setFieldModalBusy(false);
              }
            }}>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Field Name</label>
                <input
                  required
                  value={fieldModal.name}
                  onChange={e => setFieldModal({ ...fieldModal, name: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500"
                  placeholder="e.g. Property Type"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Type</label>
                <select
                  value={fieldModal.type}
                  onChange={e => setFieldModal({ ...fieldModal, type: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl p-3 focus:outline-none focus:border-indigo-500 bg-white"
                >
                  <option value="Text">Text</option>
                  <option value="Number">Number</option>
                  <option value="Dropdown">Dropdown</option>
                  <option value="Date">Date</option>
                  <option value="Checkbox">Checkbox</option>
                </select>
              </div>
              <div className="pt-2 pb-safe">
                <button
                  type="submit"
                  disabled={fieldModalBusy}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold py-4 rounded-xl shadow-lg transition"
                >
                  {fieldModalBusy ? 'Saving…' : fieldModal.id ? 'Save Changes' : 'Add Field'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className="h-16 bg-white border-t border-gray-200 flex items-center justify-around pb-safe z-40 flex-shrink-0">
        <button onClick={() => setActiveTab('home')} className={`flex flex-col items-center gap-1 w-16 transition-colors ${activeTab === 'home' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <Home size={22} strokeWidth={activeTab === 'home' ? 2.5 : 2} /><span className="text-[10px] font-medium">Home</span>
        </button>
        <button onClick={() => setActiveTab('pipeline')} className={`flex flex-col items-center gap-1 w-16 transition-colors ${activeTab === 'pipeline' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <LayoutDashboard size={22} strokeWidth={activeTab === 'pipeline' ? 2.5 : 2} /><span className="text-[10px] font-medium">Pipeline</span>
        </button>
        <button onClick={() => setActiveTab('contacts')} className={`flex flex-col items-center gap-1 w-16 transition-colors ${activeTab === 'contacts' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <Users size={22} strokeWidth={activeTab === 'contacts' ? 2.5 : 2} /><span className="text-[10px] font-medium">Contacts</span>
        </button>
        <button onClick={() => setActiveTab('jobs')} className={`flex flex-col items-center gap-1 w-16 transition-colors ${activeTab === 'jobs' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <CheckSquare size={22} strokeWidth={activeTab === 'jobs' ? 2.5 : 2} /><span className="text-[10px] font-medium">Jobs</span>
        </button>
        <button onClick={() => setActiveTab('settings')} className={`flex flex-col items-center gap-1 w-16 transition-colors ${activeTab === 'settings' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <Settings size={22} strokeWidth={activeTab === 'settings' ? 2.5 : 2} /><span className="text-[10px] font-medium">Settings</span>
        </button>
      </nav>

      {toast && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-[60] bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}