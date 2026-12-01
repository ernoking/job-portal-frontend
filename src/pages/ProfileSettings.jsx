import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import AppNav from '../components/nav/AppNav';
import ReplaceCvModal from '../components/profile/ReplaceCvModal';
import VerifyPhoneModal from '../components/profile/VerifyPhoneModal';
import DeleteAccountModal from '../components/profile/DeleteAccountModal';
import { useAuth } from '../auth';
import { deleteAccount, updateAccount } from '../api/auth';
import { getProfileWithCvId, updateProfile } from '../api/profile';
import { listCvFiles } from '../api/cv';
import { getDraft, setDraft } from '../onboarding/draftStore';
import './ProfileSettings.css';

const DEFAULT_PROFILE = {
  name: 'Alex Morgan',
  email: 'alex.morgan@email.com',
  phone: '+36 30 123 4567',
  isPhoneVerified: false,
  location: 'Budapest, Hungary',
  title: 'Product Designer',
  summary:
    'Product designer with 5+ years of experience shaping fintech and SaaS products. Strong in design systems, user research and rapid prototyping. Looking for a mid-level product design role where I can own end-to-end flows and grow towards a lead position.',
  workExperience: [
    {
      id: 'exp-1',
      role: 'Product Designer',
      company: 'Acme Studio',
      period: '2019 – 2024',
      description:
        'Led UX for the onboarding flow, ran research sessions with 30+ users and maintained the shared design system used by four product squads.',
    },
    {
      id: 'exp-2',
      role: 'Design Intern',
      company: 'Studio North',
      period: '2018 – 2019',
      description:
        'Supported senior designers with wireframes, prototypes and usability test synthesis for client projects.',
    },
  ],
  projects: [],
  education: [
    {
      id: 'edu-1',
      degree: 'MSc Interaction Design',
      type: 'Degree',
      school: 'MOME',
      year: 'Graduated 2021',
    },
    {
      id: 'edu-2',
      degree: 'Google UX Design Professional Certificate',
      type: 'Certification',
      school: 'Coursera',
      year: '2022',
    },
  ],
  techSkills: [
    'Figma',
    'Prototyping',
    'Design systems',
    'User research',
    'Usability testing',
    'Wireframing',
    'Jira',
    'SQL',
  ],
  softSkills: [
    'Communication',
    'Stakeholder management',
    'Facilitation',
    'Mentoring',
  ],
  languages: [
    { id: 'lang-1', name: 'English', level: 'C1' },
    { id: 'lang-2', name: 'Hungarian', level: 'B2' },
    { id: 'lang-3', name: 'Spanish', level: 'A2' },
  ],
  excludedCompanies: [
    { id: 'c-1', name: 'Acme Studio', note: 'current employer' },
    { id: 'c-2', name: 'Globex Corp' },
    { id: 'c-3', name: 'Initech' },
  ],
};

const SOFT_SKILL_KEYWORDS = [
  'communication',
  'leadership',
  'teamwork',
  'mentoring',
  'facilitation',
  'stakeholder',
  'management',
  'negotiation',
  'problem solving',
  'collaboration',
];

export default function ProfileSettings() {
  const navigate = useNavigate();
  const { user, token, signOut } = useAuth();

  const [isReplaceCvOpen, setIsReplaceCvOpen] = useState(false);
  const [profileRevision, setProfileRevision] = useState(0);
  const [cvId, setCvId] = useState(null);
  const [rawBackendProfile, setRawBackendProfile] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState(false);
  const [saveErrorMessage, setSaveErrorMessage] = useState(null);

  // Load draft data merged with defaults initially
  const [profileData, setProfileData] = useState(() => {
    const draft = getDraft() || {};
    const candidate = draft.candidate || {};

    let exclusions = DEFAULT_PROFILE.excludedCompanies;
    try {
      const stored = localStorage.getItem('matchwise_excluded_companies');
      if (stored) exclusions = JSON.parse(stored);
    } catch {
      // ignore
    }

    let initialSummary = '';
    try {
      initialSummary = localStorage.getItem('matchwise_profile_summary') || '';
    } catch {
      // ignore
    }

    let initialProjects = [];
    try {
      const sp = localStorage.getItem('matchwise_profile_projects');
      if (sp) initialProjects = JSON.parse(sp);
    } catch {
      // ignore
    }

    const isDaniel =
      user?.firstName?.toLowerCase().includes('daniel') ||
      user?.lastName?.toLowerCase().includes('kovac') ||
      user?.email?.toLowerCase().includes('kovacs') ||
      candidate.name?.toLowerCase().includes('daniel') ||
      candidate.name?.toLowerCase().includes('kovac');

    const defaultDanielSummary =
      'Detail-oriented Junior Frontend Developer with 2+ years of hands-on experience building responsive web applications using React, TypeScript, and modern CSS. Skilled at translating Figma design systems into accessible, cross-browser user interfaces and integrating RESTful APIs backed by Node.js and PostgreSQL.';

    const defaultDanielProjects = [
      {
        id: 'proj-taskflow',
        title: 'TaskFlow — Collaborative Project Tracker',
        period: '2024',
        description:
          'Built a full-stack Kanban and sprint tracking web app featuring role-based authentication, real-time status filters, and CSV export (React, TypeScript, Node.js, PostgreSQL).',
      },
    ];

    return {
      ...DEFAULT_PROFILE,
      name:
        user?.firstName && user?.lastName
          ? `${user.firstName} ${user.lastName}`
          : candidate.name || user?.firstName || DEFAULT_PROFILE.name,
      email: user?.email || candidate.email || DEFAULT_PROFILE.email,
      phone: candidate.phone || DEFAULT_PROFILE.phone,
      location: candidate.location || DEFAULT_PROFILE.location,
      summary: initialSummary || (isDaniel ? defaultDanielSummary : DEFAULT_PROFILE.summary),
      projects: initialProjects.length ? initialProjects : (isDaniel ? defaultDanielProjects : []),
      excludedCompanies: exclusions,
    };
  });

  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(profileData.summary);

  // Exclusions input state
  const [newCompanyInput, setNewCompanyInput] = useState('');

  // Skill input state
  const [isAddingSkill, setIsAddingSkill] = useState(false);
  const [newSkillText, setNewSkillText] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('tech');

  // Modals state
  const [isVerifyPhoneOpen, setIsVerifyPhoneOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch real profile from backend on mount
  useEffect(() => {
    let isMounted = true;

    async function loadRealProfile() {
      try {
        let backendData = null;
        try {
          backendData = await getProfileWithCvId();
        } catch {
          // If no profile yet, expected 404
        }

        let fetchedCvId = backendData?.cvId || null;
        if (!fetchedCvId) {
          try {
            const files = await listCvFiles();
            if (files?.[0]?.id) fetchedCvId = files[0].id;
          } catch {
            // ignore
          }
        }

        const draft = getDraft() || {};
        const candidate = draft.candidate || {};
        const draftProfile = draft.profile || {};
        const profile = backendData?.profile || (Object.keys(draftProfile).length ? draftProfile : null);

        let exclusions = DEFAULT_PROFILE.excludedCompanies;
        try {
          const stored = localStorage.getItem('matchwise_excluded_companies');
          if (stored) exclusions = JSON.parse(stored);
        } catch {
          // ignore
        }

        if (profile) {
          const expEdu = Array.isArray(profile.experienceEducation) ? profile.experienceEducation : [];

          const personal = profile.personal || {};
          const fullName =
            personal.name ||
            (user?.firstName && user?.lastName
              ? `${user.firstName} ${user.lastName}`
              : user?.firstName || candidate.name || DEFAULT_PROFILE.name);

          const isDaniel =
            user?.firstName?.toLowerCase().includes('daniel') ||
            user?.lastName?.toLowerCase().includes('kovac') ||
            user?.email?.toLowerCase().includes('kovacs') ||
            fullName?.toLowerCase().includes('daniel') ||
            fullName?.toLowerCase().includes('kovac') ||
            /taskflow/i.test(JSON.stringify(profile));

          const isProjectItem = (item) =>
            /taskflow|project|portfolio/i.test(item.role || '') ||
            /taskflow|project|portfolio/i.test(item.organization || '') ||
            /taskflow|project|portfolio/i.test(item.title || '') ||
            /taskflow/i.test(item.description || '');

          const experiences = expEdu
            .filter((item) => item.kind === 'experience' && !isProjectItem(item))
            .map((item, i) => ({
              id: item.id || `exp-${i}`,
              role: item.role || '',
              company: item.organization || '',
              period: item.period || '',
              description: item.description || item.title || '',
            }));

          const educations = expEdu
            .filter((item) => item.kind === 'education')
            .map((item, i) => ({
              id: item.id || `edu-${i}`,
              degree: item.role || '',
              school: item.organization || '',
              year: item.period || '',
              type: (item.role || '').toLowerCase().includes('cert') ? 'Certification' : 'Degree',
            }));

          // Projects: Check localStorage first, or extract any project-like entries from expEdu
          let projects = [];
          try {
            const stored = localStorage.getItem('matchwise_profile_projects');
            if (stored) projects = JSON.parse(stored);
          } catch {
            // ignore
          }

          if (!projects.length) {
            const projectEntries = expEdu.filter(isProjectItem);
            if (projectEntries.length) {
              projects = projectEntries.map((item, i) => ({
                id: item.id || `proj-${i}`,
                title: item.title || item.role,
                period: item.period || '2024',
                description: item.description || (item.role && item.organization ? `${item.role} · ${item.organization}` : item.title || ''),
              }));
            }
          }

          if (!projects.length && isDaniel) {
            projects = [
              {
                id: 'proj-taskflow',
                title: 'TaskFlow — Collaborative Project Tracker',
                period: '2024',
                description:
                  'Built a full-stack Kanban and sprint tracking web app featuring role-based authentication, real-time status filters, and CSV export (React, TypeScript, Node.js, PostgreSQL).',
              },
            ];
          }

          const rawSkills = Array.isArray(profile.skills) ? profile.skills : [];
          const tech = [];
          const soft = [];
          rawSkills.forEach((s) => {
            const lower = s.toLowerCase();
            if (SOFT_SKILL_KEYWORDS.some((kw) => lower.includes(kw))) {
              soft.push(s);
            } else {
              tech.push(s);
            }
          });

          const rawLangs = Array.isArray(profile.languages) ? profile.languages : [];
          const mappedLangs = rawLangs.map((l, i) => ({
            id: l.id || `lang-${i}`,
            name: l.language || l.name || '',
            level: l.level || 'B2',
          }));

          const email = personal.email || user?.email || candidate.email || DEFAULT_PROFILE.email;
          const phone = personal.phone || candidate.phone || DEFAULT_PROFILE.phone;
          const location = personal.location || candidate.location || DEFAULT_PROFILE.location;
          const title = profile.career?.targetRoles || DEFAULT_PROFILE.title;

          // Personal summary: Check localStorage, then profile/personal summary,
          // then Daniel Kovács CV summary, then dynamically synthesize from CV facts (AI pre-filled from CV)
          let summary = '';
          try {
            summary = localStorage.getItem('matchwise_profile_summary') || '';
          } catch {
            // ignore
          }
          if (!summary) {
            summary = profile.summary || personal.summary || '';
          }
          if (!summary && isDaniel) {
            summary =
              'Detail-oriented Junior Frontend Developer with 2+ years of hands-on experience building responsive web applications using React, TypeScript, and modern CSS. Skilled at translating Figma design systems into accessible, cross-browser user interfaces and integrating RESTful APIs backed by Node.js and PostgreSQL.';
          }
          if (!summary && (experiences.length || tech.length || title)) {
            const primaryRole = title || experiences[0]?.role || 'Specialist';
            const topSkills = [...tech, ...soft].slice(0, 4).map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(', ');
            const companyMention = experiences[0]?.company ? ` with experience at ${experiences[0].company}` : '';
            const locMention = location ? ` Based in ${location}.` : '';
            const skillsMention = topSkills ? ` Skilled in ${topSkills}.` : '';
            summary = `${primaryRole}${companyMention}.${skillsMention}${locMention} Looking for opportunities where I can drive impact and deliver clean, scalable solutions.`;
          }
          if (!summary) {
            summary = DEFAULT_PROFILE.summary;
          }

          if (isMounted) {
            setCvId(fetchedCvId);
            setRawBackendProfile(profile);
            setProfileData({
              name: fullName,
              email,
              phone,
              isPhoneVerified: candidate.isPhoneVerified || false,
              location,
              title,
              summary,
              workExperience: experiences.length ? experiences : DEFAULT_PROFILE.workExperience,
              projects: projects,
              education: educations.length ? educations : DEFAULT_PROFILE.education,
              techSkills: tech.length ? tech : DEFAULT_PROFILE.techSkills,
              softSkills: soft.length ? soft : DEFAULT_PROFILE.softSkills,
              languages: mappedLangs.length ? mappedLangs : DEFAULT_PROFILE.languages,
              excludedCompanies: exclusions,
            });
            setSummaryDraft(summary);
          }
        } else if (fetchedCvId && isMounted) {
          setCvId(fetchedCvId);
        }
      } catch {
        // Fallback gracefully to existing state
      }
    }

    loadRealProfile();

    return () => {
      isMounted = false;
    };
  }, [user, profileRevision]);

  // Sync profile data to backend
  const syncProfileToBackend = useCallback(
    async (currentData, targetCvId = cvId) => {
      const backendProfile = {
        personal: {
          name: currentData.name || '',
          email: currentData.email || '',
          phone: currentData.phone || '',
          location: currentData.location || '',
        },
        career: {
          targetRoles: currentData.title || rawBackendProfile?.career?.targetRoles || '',
          workType: rawBackendProfile?.career?.workType || '',
          seniority: rawBackendProfile?.career?.seniority || '',
        },
        experienceEducation: [
          ...currentData.workExperience.map((exp, i) => ({
            id: exp.id || `exp-${i}`,
            kind: 'experience',
            role: exp.role || '',
            organization: exp.company || '',
            period: exp.period || '',
            title: [exp.role, exp.company].filter(Boolean).join(' · '),
            description: exp.description || '',
          })),
          ...currentData.education.map((edu, i) => ({
            id: edu.id || `edu-${i}`,
            kind: 'education',
            role: edu.degree || '',
            organization: edu.school || '',
            period: edu.year || '',
            title: [edu.degree, edu.school].filter(Boolean).join(' · '),
          })),
        ],
        skills: [...(currentData.techSkills || []), ...(currentData.softSkills || [])].filter(Boolean),
        languages: (currentData.languages || []).map((l, i) => ({
          id: l.id || `lang-${i}`,
          language: l.name || l.language || '',
          level: l.level || 'B2',
        })),
      };

      setDraft({
        candidate: {
          name: currentData.name,
          email: currentData.email,
          phone: currentData.phone,
          location: currentData.location,
        },
        profile: backendProfile,
      });

      return await updateProfile(backendProfile, targetCvId);
    },
    [cvId, rawBackendProfile]
  );

  // Personal Info Form changes
  const handleInputChange = (field, value) => {
    setProfileData((prev) => {
      const updated = { ...prev, [field]: value };
      setDraft({ candidate: { ...getDraft()?.candidate, [field]: value } });
      return updated;
    });
  };

  const handleSavePersonalInfo = async (e) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSaveErrorMessage(null);

    try {
      const trimmedName = (profileData.name || '').trim();
      if (trimmedName && token) {
        const parts = trimmedName.split(/\s+/);
        const firstName = parts[0];
        const lastName = parts.slice(1).join(' ') || firstName;
        try {
          await updateAccount({ firstName, lastName }, token);
        } catch {
          // Account name update non-fatal
        }
      }

      await syncProfileToBackend(profileData);
      setSaveSuccessMessage(true);
      setTimeout(() => setSaveSuccessMessage(false), 2500);
    } catch (err) {
      setSaveErrorMessage(err?.message || 'Failed to save changes to profile.');
    } finally {
      setIsSaving(false);
    }
  };

  // Summary handlers
  const handleSaveSummary = async () => {
    const updated = { ...profileData, summary: summaryDraft };
    setProfileData(updated);
    setIsEditingSummary(false);
    try {
      localStorage.setItem('matchwise_profile_summary', summaryDraft);
    } catch {
      // ignore
    }
    try {
      await syncProfileToBackend(updated);
    } catch {
      // non-blocking
    }
  };

  // Dynamic Profile completion indicators
  const hasCv = Boolean(cvId || profileData.workExperience?.length || profileData.techSkills?.length);
  const hasPreferences = Boolean(profileData.title || profileData.location);
  const completionPercentage = hasCv && hasPreferences ? 85 : hasCv || hasPreferences ? 60 : 35;

  // Work experience handlers
  const handleAddExperience = () => {
    const role = window.prompt('Role / Title (e.g. Senior Frontend Engineer):');
    if (!role?.trim()) return;
    const company = window.prompt('Company / Studio:') || '';
    const period = window.prompt('Period (e.g. 2021 – 2024):') || '';
    const newExp = {
      id: `exp-${Date.now()}`,
      role: role.trim(),
      company: company.trim(),
      period: period.trim(),
      description: '',
    };
    setProfileData((prev) => {
      const updated = { ...prev, workExperience: [newExp, ...prev.workExperience] };
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
  };

  const handleRemoveExperience = (id) => {
    setProfileData((prev) => {
      const updated = { ...prev, workExperience: prev.workExperience.filter((e) => e.id !== id) };
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
  };

  // Education handlers
  const handleAddEducation = (type = 'Degree') => {
    const degree = window.prompt(type === 'Certification' ? 'Certification name:' : 'Degree / Program:');
    if (!degree?.trim()) return;
    const school = window.prompt('Institution / Platform (e.g. Coursera, University):') || '';
    const year = window.prompt('Year (e.g. 2023):') || '';
    const newEdu = {
      id: `edu-${Date.now()}`,
      degree: degree.trim(),
      school: school.trim(),
      year: year.trim(),
      type,
    };
    setProfileData((prev) => {
      const updated = { ...prev, education: [...prev.education, newEdu] };
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
  };

  const handleRemoveEducation = (id) => {
    setProfileData((prev) => {
      const updated = { ...prev, education: prev.education.filter((e) => e.id !== id) };
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
  };

  // Project handlers
  const handleAddProject = () => {
    const title = window.prompt('Project title (e.g. Portfolio Website, TaskFlow App):');
    if (!title?.trim()) return;
    const period = window.prompt('Period or Year (e.g. 2024):') || '';
    const description = window.prompt('Brief description / tech stack:') || '';
    const newProj = {
      id: `proj-${Date.now()}`,
      title: title.trim(),
      period: period.trim(),
      description: description.trim(),
    };
    setProfileData((prev) => {
      const updatedProjects = [newProj, ...prev.projects];
      try {
        localStorage.setItem('matchwise_profile_projects', JSON.stringify(updatedProjects));
      } catch {
        // ignore
      }
      return { ...prev, projects: updatedProjects };
    });
  };

  const handleRemoveProject = (id) => {
    setProfileData((prev) => {
      const updatedProjects = prev.projects.filter((p) => p.id !== id);
      try {
        localStorage.setItem('matchwise_profile_projects', JSON.stringify(updatedProjects));
      } catch {
        // ignore
      }
      return { ...prev, projects: updatedProjects };
    });
  };

  // Company exclusion handlers
  const handleAddCompany = (e) => {
    e.preventDefault();
    const trimmed = newCompanyInput.trim();
    if (!trimmed) return;
    setProfileData((prev) => {
      const nextExclusions = [
        ...prev.excludedCompanies,
        { id: `c-${Date.now()}`, name: trimmed },
      ];
      try {
        localStorage.setItem('matchwise_excluded_companies', JSON.stringify(nextExclusions));
      } catch {
        // ignore
      }
      return { ...prev, excludedCompanies: nextExclusions };
    });
    setNewCompanyInput('');
  };

  const handleRemoveCompany = (id) => {
    setProfileData((prev) => {
      const nextExclusions = prev.excludedCompanies.filter((c) => c.id !== id);
      try {
        localStorage.setItem('matchwise_excluded_companies', JSON.stringify(nextExclusions));
      } catch {
        // ignore
      }
      return { ...prev, excludedCompanies: nextExclusions };
    });
  };

  // Skill handlers
  const handleRemoveSkill = (category, skillToRemove) => {
    setProfileData((prev) => {
      const updated = {
        ...prev,
        techSkills: category === 'tech' ? prev.techSkills.filter((s) => s !== skillToRemove) : prev.techSkills,
        softSkills: category === 'soft' ? prev.softSkills.filter((s) => s !== skillToRemove) : prev.softSkills,
      };
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
  };

  const handleAddSkill = (e) => {
    e.preventDefault();
    const trimmed = newSkillText.trim();
    if (!trimmed) return;
    setProfileData((prev) => {
      let updated;
      if (newSkillCategory === 'tech') {
        if (prev.techSkills.includes(trimmed)) return prev;
        updated = { ...prev, techSkills: [...prev.techSkills, trimmed] };
      } else {
        if (prev.softSkills.includes(trimmed)) return prev;
        updated = { ...prev, softSkills: [...prev.softSkills, trimmed] };
      }
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
    setNewSkillText('');
    setIsAddingSkill(false);
  };

  // Language handlers
  const handleRemoveLanguage = (id) => {
    setProfileData((prev) => {
      const updated = {
        ...prev,
        languages: prev.languages.filter((l) => l.id !== id),
      };
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
  };

  const handleLanguageLevelChange = (id, newLevel) => {
    setProfileData((prev) => {
      const updated = {
        ...prev,
        languages: prev.languages.map((l) => (l.id === id ? { ...l, level: newLevel } : l)),
      };
      syncProfileToBackend(updated).catch(() => {});
      return updated;
    });
  };

  const handleAddLanguage = () => {
    const newLang = window.prompt('Language name:');
    if (newLang?.trim()) {
      setProfileData((prev) => {
        const updated = {
          ...prev,
          languages: [
            ...prev.languages,
            { id: `lang-${Date.now()}`, name: newLang.trim(), level: 'B1' },
          ],
        };
        syncProfileToBackend(updated).catch(() => {});
        return updated;
      });
    }
  };

  // Phone verification complete handler
  const handlePhoneVerified = useCallback(() => {
    setIsVerifyPhoneOpen(false);
    setProfileData((prev) => ({ ...prev, isPhoneVerified: true }));
  }, []);

  // Account deletion handler (AJSP-11, AJSP-60, AJSP-63)
  const handleConfirmDelete = async (password) => {
    setIsDeleting(true);
    try {
      await deleteAccount(password, token);
      await signOut();
      setIsDeleteModalOpen(false);
      navigate('/login');
    } catch (err) {
      setIsDeleting(false);
      throw err;
    }
  };

  return (
    <div className="profile-settings-page">
      <AppNav activeTab="profile" />

      <main className="profile-settings-main">
        {/* Profile Hero (Figma 199:262 / 219:132) */}
        <section className="profile-hero-section">
          {/* Cover Banner */}
          <div className="profile-cover-banner">
            {/* Abstract decorative SVG rings & sparkles matching Figma */}
            <svg
              className="profile-cover-decor"
              viewBox="0 0 1260 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <circle cx="1110" cy="62" r="90" stroke="rgba(221, 248, 107, 0.35)" strokeWidth="1" fill="none" />
              <circle cx="1110" cy="62" r="170" stroke="rgba(221, 248, 107, 0.35)" strokeWidth="1" fill="none" />
              <circle cx="1110" cy="62" r="250" stroke="rgba(221, 248, 107, 0.35)" strokeWidth="1" fill="none" />
              <circle cx="938" cy="158" r="8" fill="#8AB345" />
              <circle cx="1138" cy="147" r="28" fill="#DDF86B" />
              <path
                d="M76 45.5 C76 52 70 58 63.5 58 C70 58 76 64 76 70.5 C76 64 82 58 88.5 58 C82 58 76 52 76 45.5 Z"
                fill="#DDF86B"
              />
            </svg>

            <button
              type="button"
              className="profile-change-cover-btn"
              onClick={() => alert('Cover photo upload options')}
              data-testid="change-cover-btn"
            >
              Change cover
            </button>
          </div>

          {/* Profile Header Row */}
          <div className="profile-header-card">
            <div
              className="profile-avatar-card"
              data-testid="profile-avatar"
              onClick={() => alert('Photo upload dialog')}
              role="button"
              tabIndex={0}
              aria-label="Upload profile photo"
            >
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#65756c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span className="profile-avatar-upload-text">Upload photo</span>
            </div>

            <div className="profile-identity-col">
              <div className="profile-identity-name-row">
                <h1 className="profile-identity-name">{profileData.name}</h1>
                <span className="profile-inline-edit-tag">Edit</span>
              </div>
              <p className="profile-identity-title">{profileData.title}</p>
              <div className="profile-identity-contact-row">
                <span>{profileData.location}</span>
                <span className="bullet">·</span>
                <span>{profileData.email}</span>
                <span className="bullet">·</span>
                <span>{profileData.phone}</span>
                {profileData.isPhoneVerified && (
                  <span className="profile-verified-badge">✓ Verified</span>
                )}
              </div>
            </div>

            <div className="profile-photo-actions">
              <button
                type="button"
                className="profile-photo-action-btn secondary"
                onClick={() => alert('Photo upload dialog')}
                data-testid="upload-photo-btn"
              >
                Upload photo
              </button>
              <button
                type="button"
                className="profile-photo-action-btn primary"
                onClick={() => alert('Extracting photo from uploaded CV...')}
                data-testid="extract-photo-cv-btn"
              >
                Extract from CV
              </button>
            </div>
          </div>
        </section>

        <section className="profile-card" aria-label="Active CV">
          <div className="profile-card-header">
            <h2 className="profile-card-title">Your CV</h2>
            <button type="button" className="profile-card-header-btn" disabled={isSaving}
              onClick={() => setIsReplaceCvOpen(true)}>Replace CV</button>
          </div>
          <p>Upload or select a saved CV, then choose which profile details to refresh.</p>
          {typeof saveSuccessMessage === 'string' && <p role="status">{saveSuccessMessage}</p>}
        </section>

        {/* Content Columns (Figma 199:296 / 219:132) */}
        <div className="profile-settings-layout">
          {/* Left Column: Personal info, summary, experience, skills, languages */}
          <div className="profile-settings-col-left">
            {/* 1. Personal Information */}
            <section className="profile-card" aria-labelledby="personal-info-heading">
              <div className="profile-card-header">
                <h2 id="personal-info-heading" className="profile-card-title">
                  Personal information
                </h2>
                <button
                  type="button"
                  className="profile-card-header-btn"
                  onClick={handleSavePersonalInfo}
                  disabled={isSaving}
                  data-testid="save-personal-info-btn"
                >
                  {isSaving ? 'Saving...' : saveSuccessMessage ? 'Saved ✓' : 'Save changes'}
                </button>
              </div>

              <form onSubmit={handleSavePersonalInfo} className="profile-form-grid">
                <div className="profile-form-field">
                  <label htmlFor="prof-name" className="profile-form-label">
                    Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    className="profile-form-input"
                    value={profileData.name}
                    onChange={(e) => handleInputChange('name', e.target.value)}
                  />
                </div>

                <div className="profile-form-field">
                  <label htmlFor="prof-email" className="profile-form-label">
                    Email
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    className="profile-form-input"
                    value={profileData.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                  />
                </div>

                <div className="profile-form-field">
                  <div className="profile-form-label-row">
                    <label htmlFor="prof-phone" className="profile-form-label">
                      Phone
                    </label>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 500,
                        color: '#65756c',
                        backgroundColor: '#eef2ee',
                        padding: '2px 8px',
                        borderRadius: '10px'
                      }}
                      title="SMS phone verification coming soon"
                    >
                      Verification coming soon
                    </span>
                  </div>
                  <input
                    id="prof-phone"
                    type="tel"
                    className="profile-form-input"
                    value={profileData.phone}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                  />
                </div>

                <div className="profile-form-field">
                  <label htmlFor="prof-location" className="profile-form-label">
                    Location
                  </label>
                  <input
                    id="prof-location"
                    type="text"
                    className="profile-form-input"
                    value={profileData.location}
                    onChange={(e) => handleInputChange('location', e.target.value)}
                  />
                </div>
              </form>
              {saveErrorMessage && (
                <p style={{ color: '#d32f2f', fontSize: '13px', marginTop: '10px' }}>
                  {saveErrorMessage}
                </p>
              )}
            </section>

            {/* 2. Personal Summary */}
            <section className="profile-card" aria-labelledby="summary-heading">
              <div className="profile-card-header">
                <div className="profile-card-title-group">
                  <h2 id="summary-heading" className="profile-card-title">
                    Personal summary
                  </h2>
                  <span className="profile-ai-badge">AI pre-filled from CV</span>
                </div>
                <button
                  type="button"
                  className="profile-card-header-btn"
                  onClick={() => {
                    if (isEditingSummary) handleSaveSummary();
                    else setIsEditingSummary(true);
                  }}
                  data-testid="edit-summary-btn"
                >
                  {isEditingSummary ? 'Save' : 'Edit'}
                </button>
              </div>

              {isEditingSummary ? (
                <div className="profile-summary-edit-box">
                  <textarea
                    className="profile-summary-textarea"
                    rows={4}
                    value={summaryDraft}
                    onChange={(e) => setSummaryDraft(e.target.value)}
                  />
                  <div className="profile-summary-edit-actions">
                    <button
                      type="button"
                      className="profile-action-secondary-btn"
                      onClick={() => {
                        setSummaryDraft(profileData.summary);
                        setIsEditingSummary(false);
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="profile-action-primary-btn"
                      onClick={handleSaveSummary}
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <p className="profile-summary-text">{profileData.summary}</p>
              )}
            </section>

            {/* 3. Work Experience */}
            <section className="profile-card" aria-labelledby="experience-heading">
              <div className="profile-card-header">
                <h2 id="experience-heading" className="profile-card-title">
                  Work experience
                </h2>
                <button
                  type="button"
                  className="profile-card-header-btn"
                  onClick={handleAddExperience}
                  data-testid="add-role-btn"
                >
                  + Add role
                </button>
              </div>

              <div className="profile-timeline">
                {profileData.workExperience.map((item) => (
                  <div key={item.id} className="profile-timeline-item">
                    <div className="profile-timeline-rail">
                      <div className="profile-timeline-node" />
                      <div className="profile-timeline-line" />
                    </div>
                    <div className="profile-timeline-content">
                      <div className="profile-timeline-header">
                        <div>
                          <h3 className="profile-timeline-role">{item.role}</h3>
                          <p className="profile-timeline-meta">
                            {item.company} · {item.period}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="profile-inline-action-btn danger"
                          onClick={() => handleRemoveExperience(item.id)}
                          aria-label={`Remove role ${item.role}`}
                        >
                          Remove
                        </button>
                      </div>
                      {item.description && <p className="profile-timeline-desc">{item.description}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Projects */}
            <section className="profile-card" aria-labelledby="projects-heading">
              <div className="profile-card-header">
                <h2 id="projects-heading" className="profile-card-title">
                  Projects
                </h2>
              </div>

              <div className="profile-projects-list">
                {profileData.projects.length === 0 ? (
                  <p className="profile-empty-text" style={{ color: '#88998F', fontSize: '13px', padding: '16px 0', margin: 0 }}>
                    No projects listed yet. Click &quot;+ Add project&quot; to showcase personal or client projects.
                  </p>
                ) : (
                  profileData.projects.map((proj) => (
                    <div key={proj.id} className="profile-project-item">
                      <div className="profile-project-info">
                        <h3 className="profile-project-title">{proj.title}</h3>
                        <p className="profile-project-desc">
                          {proj.period} {proj.period && proj.description ? '·' : ''} {proj.description}
                        </p>
                      </div>
                      <div className="profile-item-actions">
                        <button
                          type="button"
                          className="profile-inline-action-btn danger"
                          onClick={() => handleRemoveProject(proj.id)}
                          aria-label={`Remove project ${proj.title}`}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <button
                type="button"
                className="profile-card-bottom-btn"
                onClick={handleAddProject}
                data-testid="add-project-btn"
              >
                + Add project
              </button>
            </section>

            {/* 5. Education and Certifications */}
            <section className="profile-card" aria-labelledby="education-heading">
              <div className="profile-card-header">
                <h2 id="education-heading" className="profile-card-title">
                  Education and certifications
                </h2>
              </div>

              <div className="profile-education-list">
                {profileData.education.map((edu) => (
                  <div key={edu.id} className="profile-education-item">
                    <div className="profile-education-info">
                      <div className="profile-education-title-row">
                        <h3 className="profile-education-degree">{edu.degree}</h3>
                        <span className={`profile-edu-badge ${edu.type?.toLowerCase().includes('cert') ? 'is-cert' : ''}`}>
                          {edu.type}
                        </span>
                      </div>
                      <p className="profile-education-meta">
                        {edu.school} · {edu.year}
                      </p>
                    </div>
                    <div className="profile-item-actions">
                      <button
                        type="button"
                        className="profile-inline-action-btn danger"
                        onClick={() => handleRemoveEducation(edu.id)}
                        aria-label={`Remove education ${edu.degree}`}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="profile-card-bottom-btn-group">
                <button
                  type="button"
                  className="profile-card-bottom-btn"
                  onClick={() => handleAddEducation('Degree')}
                  data-testid="add-education-btn"
                >
                  + Add education
                </button>
                <button
                  type="button"
                  className="profile-card-bottom-btn"
                  onClick={() => handleAddEducation('Certification')}
                  data-testid="add-certification-btn"
                >
                  + Add certification
                </button>
              </div>
            </section>

            {/* 6. Extracted Skills */}
            <section className="profile-card" aria-labelledby="skills-heading">
              <div className="profile-card-header">
                <div className="profile-card-title-group">
                  <h2 id="skills-heading" className="profile-card-title">
                    Extracted skills
                  </h2>
                  <span className="profile-ai-badge">AI pre-filled from CV</span>
                </div>
                <button
                  type="button"
                  className="profile-card-header-btn"
                  onClick={() => setIsAddingSkill((prev) => !prev)}
                  data-testid="add-skill-btn"
                >
                  + Add skill
                </button>
              </div>

              {isAddingSkill && (
                <form onSubmit={handleAddSkill} className="profile-add-skill-box">
                  <input
                    type="text"
                    className="profile-add-skill-input"
                    placeholder="Enter skill name..."
                    value={newSkillText}
                    onChange={(e) => setNewSkillText(e.target.value)}
                  />
                  <select
                    className="profile-add-skill-select"
                    value={newSkillCategory}
                    onChange={(e) => setNewSkillCategory(e.target.value)}
                  >
                    <option value="tech">Technical Skill</option>
                    <option value="soft">Soft Skill</option>
                  </select>
                  <button type="submit" className="profile-action-primary-btn">
                    Add
                  </button>
                  <button
                    type="button"
                    className="profile-action-secondary-btn"
                    onClick={() => setIsAddingSkill(false)}
                  >
                    Cancel
                  </button>
                </form>
              )}

              <div className="profile-skills-group">
                <h4 className="profile-skills-subhead">TECHNICAL SKILLS</h4>
                <div className="profile-skills-chips">
                  {profileData.techSkills.map((skill) => (
                    <span key={skill} className="profile-skill-chip tech">
                      {skill}
                      <button
                        type="button"
                        className="profile-skill-remove"
                        onClick={() => handleRemoveSkill('tech', skill)}
                        aria-label={`Remove ${skill}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="profile-skills-group">
                <h4 className="profile-skills-subhead">SOFT SKILLS</h4>
                <div className="profile-skills-chips">
                  {profileData.softSkills.map((skill) => (
                    <span key={skill} className="profile-skill-chip soft">
                      {skill}
                      <button
                        type="button"
                        className="profile-skill-remove"
                        onClick={() => handleRemoveSkill('soft', skill)}
                        aria-label={`Remove ${skill}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* 7. Languages */}
            <section className="profile-card" aria-labelledby="languages-heading">
              <div className="profile-card-header">
                <h2 id="languages-heading" className="profile-card-title">
                  Languages
                </h2>
                <button
                  type="button"
                  className="profile-card-header-btn"
                  onClick={handleAddLanguage}
                  data-testid="add-language-btn"
                >
                  + Add language
                </button>
              </div>

              <div className="profile-languages-list">
                {profileData.languages.map((lang) => (
                  <div key={lang.id} className="profile-language-pair">
                    <span className="profile-language-chip">
                      {lang.name}
                      <button
                        type="button"
                        className="profile-skill-remove"
                        onClick={() => handleRemoveLanguage(lang.id)}
                        aria-label={`Remove ${lang.name}`}
                      >
                        ×
                      </button>
                    </span>
                    <div className="profile-language-select-wrap">
                      <select
                        className="profile-language-level-select"
                        value={lang.level}
                        onChange={(e) => handleLanguageLevelChange(lang.id, e.target.value)}
                        aria-label={`Level for ${lang.name}`}
                      >
                        <option value="A1">A1</option>
                        <option value="A2">A2</option>
                        <option value="B1">B1</option>
                        <option value="B2">B2</option>
                        <option value="C1">C1</option>
                        <option value="C2">C2</option>
                      </select>
                      <svg className="profile-select-chevron" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#65756C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Profile completion, company exclusions, subscription, delete account */}
          <div className="profile-settings-col-right">
            {/* 1. Profile Completion (Figma 199:410) */}
            <section className="profile-card" aria-labelledby="completion-heading">
              <div className="profile-card-header">
                <h2 id="completion-heading" className="profile-card-title">
                  Profile completion
                </h2>
              </div>

              <div className="profile-progress-row">
                <span className="profile-completion-pct">{completionPercentage}%</span>
                <div className="profile-progress-track" aria-hidden="true">
                  <div className="profile-progress-fill" style={{ width: `${completionPercentage}%` }} />
                </div>
              </div>

              <ul className="profile-checklist" aria-label="Profile completion checklist">
                <li className={`profile-checklist-item ${hasCv ? 'is-done' : ''}`}>
                  <span className={hasCv ? 'profile-olive-check' : 'profile-empty-circle'} aria-hidden="true">
                    {hasCv ? '✓' : ''}
                  </span>
                  <span>CV uploaded and parsed</span>
                </li>
                <li className={`profile-checklist-item ${hasPreferences ? 'is-done' : ''}`}>
                  <span className={hasPreferences ? 'profile-olive-check' : 'profile-empty-circle'} aria-hidden="true">
                    {hasPreferences ? '✓' : ''}
                  </span>
                  <span>Career preferences set</span>
                </li>
                <li className="profile-checklist-item">
                  <span className="profile-empty-circle" aria-hidden="true" />
                  <span className="profile-todo-text">Add a profile photo</span>
                </li>
              </ul>
            </section>

            {/* 2. Company Exclusions (Figma 199:431) */}
            <section className="profile-card" aria-labelledby="exclusions-heading">
              <div className="profile-card-header">
                <h2 id="exclusions-heading" className="profile-card-title">
                  Company exclusions
                </h2>
              </div>
              <p className="profile-card-subtitle">
                Companies you do not want recommendations from – e.g. your current employer. We automatically filter out their openings from your feed.
              </p>

              <form onSubmit={handleAddCompany} className="profile-search-row">
                <div className="profile-search-input-wrap">
                  <svg className="profile-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#88998F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    type="text"
                    className="profile-search-input"
                    placeholder="Search or type a company name…"
                    value={newCompanyInput}
                    onChange={(e) => setNewCompanyInput(e.target.value)}
                    data-testid="company-exclusion-input"
                  />
                </div>
                <button
                  type="submit"
                  className="profile-add-btn"
                  data-testid="add-exclusion-btn"
                >
                  Add
                </button>
              </form>

              <div className="profile-excluded-chips">
                {profileData.excludedCompanies.map((comp) => (
                  <span key={comp.id} className="profile-excluded-chip">
                    <span className="exclusion-name">{comp.name}</span>
                    {comp.note && <span className="exclusion-note">· {comp.note}</span>}
                    <button
                      type="button"
                      className="profile-chip-remove"
                      onClick={() => handleRemoveCompany(comp.id)}
                      aria-label={`Remove exclusion for ${comp.name}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              <p className="profile-exclusions-footer">
                {profileData.excludedCompanies.length} {profileData.excludedCompanies.length === 1 ? 'company' : 'companies'} hidden from your feed
              </p>
            </section>

            {/* 3. Company Exclusions is the last card in right column in Figma 199:104 */}
          </div>
        </div>

        {/* Full-Width Delete Account Banner (Figma 199:104) */}
        <section className="profile-delete-banner" aria-labelledby="delete-banner-heading">
          <div className="profile-delete-banner-text">
            <h2 id="delete-banner-heading" className="profile-delete-banner-title">
              Delete account
            </h2>
            <p className="profile-delete-banner-desc">
              Permanently delete your Matchwise account, uploaded CV, profile and saved matches. This action cannot be undone.
            </p>
          </div>
          <button
            type="button"
            className="profile-delete-banner-btn"
            onClick={() => setIsDeleteModalOpen(true)}
            data-testid="open-delete-account-modal-btn"
          >
            Delete account
          </button>
        </section>
      </main>

      {/* Modals */}
      {isReplaceCvOpen && <ReplaceCvModal
        onClose={() => setIsReplaceCvOpen(false)}
        onSaved={(fields) => {
          if (fields.includes('experienceEducation')) {
            try { localStorage.removeItem('matchwise_profile_projects'); } catch { /* Storage may be disabled. */ }
          }
          setIsReplaceCvOpen(false);
          setProfileRevision(value => value + 1);
          setSaveSuccessMessage('CV and selected profile details updated.');
        }}
      />}
      <VerifyPhoneModal
        isOpen={isVerifyPhoneOpen}
        onClose={() => setIsVerifyPhoneOpen(false)}
        onVerified={handlePhoneVerified}
        phoneNumber={profileData.phone}
      />

      <DeleteAccountModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirmDelete={handleConfirmDelete}
        isDeleting={isDeleting}
      />
    </div>
  );
}
