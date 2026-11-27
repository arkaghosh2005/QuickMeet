import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Video, Users, Calendar, ArrowRight, LogOut, UserPlus } from 'lucide-react';
import Button from '../components/Button';
import Input from '../components/Input';
import DarkModeToggle from '../components/DarkModeToggle';
import SEO from '../components/SEO';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export const formatMeetingCode = (value) => {
    if (!value) return '';
    let str = value.trim();
    // If a full URL or path is pasted, extract the last segment
    if (str.includes('/')) {
        const parts = str.split('/');
        str = parts[parts.length - 1];
    }
    // Keep only alphanumeric characters and limit to 10
    const raw = str.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const parts = [];
    if (raw.length > 0) parts.push(raw.slice(0, 3));
    if (raw.length > 3) parts.push(raw.slice(3, 7));
    if (raw.length > 7) parts.push(raw.slice(7, 10));
    return parts.join('-');
};

const MeetingEntryPage = () => {
    const [meetingCode, setMeetingCode] = useState('');
    const [error, setError] = useState('');
    const { userData, logout, isGuest } = useAuth();
    const { isDarkMode } = useTheme();
    const navigate = useNavigate();

    useEffect(() => {
        // Block back navigation
        const blockNav = (e) => {
            e.preventDefault();
            window.history.pushState(null, "", window.location.href);
        };

        window.history.pushState(null, "", window.location.href);
        window.addEventListener("popstate", blockNav);

        return () => {
            window.removeEventListener("popstate", blockNav);
        };
    }, []);

    const generateMeetingCode = () => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        const bytes = crypto.getRandomValues(new Uint8Array(10));
        const randomString = Array.from(bytes, b => chars[b % chars.length]).join('');
        return randomString.slice(0, 3) + '-' + randomString.slice(3, 7) + '-' + randomString.slice(7);
    };

    const handleJoinMeeting = () => {
        const trimmedCode = meetingCode.trim();
        if (!trimmedCode) {
            setError('Please enter a meeting code');
            return;
        }
        if (!/^[A-Z0-9]{3}-[A-Z0-9]{4}-[A-Z0-9]{3}$/.test(trimmedCode)) {
            setError('Code must be in the correct format (A1B-C23D-4E5)');
            return;
        }
        setError('');
        navigate(`/pre-call/${trimmedCode}`);
    };

    const handleStartNewMeeting = () => {
        const newCode = generateMeetingCode();
        sessionStorage.setItem(`created_${newCode}`, 'true');
        navigate(`/pre-call/${newCode}`);
    };

    const handleLogout = () => {
        logout();
        navigate("/", { state: { fromLogout: true } });
    };

    const handleMeetingCodeChange = (event) => {
        const formatted = formatMeetingCode(event.target.value);
        setMeetingCode(formatted);
        if (error) setError('');
    };

    const quickActions = [
        {
            icon: <Calendar className="w-8 h-8 text-purple-600" />,
            title: 'Schedule Meeting',
            description: 'Plan a meeting for later',
            onClick: () => navigate('/schedule-meeting'),
        },
        {
            icon: <Users className="w-8 h-8 text-orange-600" />,
            title: 'Meeting History',
            description: 'View past meetings',
            onClick: () => navigate('/meeting-history'),
        },
        {
            icon: <Video className="w-8 h-8 text-red-600" />,
            title: 'Settings',
            description: 'Manage your account & preferences',
            onClick: () => navigate('/settings'),
        },
    ];

    return (
        <>
            <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded-lg">
                Skip to content
            </a>
            <SEO
                title="Meeting Dashboard"
                description="Start a new video meeting or join an existing one. Create rooms, view meeting history, and manage your QuickMeet experience."
                path="/meeting-entry"
                noIndex={true}
            />
            <div className={`min-h-screen ${isDarkMode
                ? "bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900"
                : "bg-gradient-to-br from-blue-50 via-white to-green-50"
                } animate-fadeInUp`}>
                {/* Header */}
                <header className={`${isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white"} shadow-xs border-b`}>
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex justify-between items-center h-16">
                            <div className="flex items-center space-x-2">
                                <Video className="w-8 h-8 text-blue-600" />
                                <span className={`text-xl font-bold ${isDarkMode ? "text-white" : "text-gray-900"}`}>
                                    QuickMeet
                                </span>
                            </div>

                            <div className="flex items-center space-x-4">
                                <DarkModeToggle />
                                <span className={`hidden sm:inline ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}>
                                    Welcome, <strong>{userData?.name}</strong>
                                </span>
                                <Button
                                    variant="ghost"
                                    onClick={handleLogout}
                                    className={`flex items-center space-x-2 ${isDarkMode ? "text-gray-300 hover:bg-gray-700" : ""}`}
                                >
                                    <LogOut className="w-5 h-5" />
                                    <span className="hidden xs:inline">Sign Out</span>
                                </Button>
                            </div>
                        </div>
                    </div>
                </header>

                {/* Main Content */}
                <main id="main-content" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12">
                    <div className="text-center mb-6 sm:mb-12">
                        <h1 className={`text-3xl sm:text-4xl font-bold mb-4 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
                            Ready to connect?
                        </h1>
                        <p className={`text-xl ${isDarkMode ? "text-gray-300" : "text-gray-600"}`}>
                            Start a new meeting or join an existing one
                        </p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-8">
                        {/* Join Meeting */}
                        <div className={`${isDarkMode ? "bg-gray-800 border border-gray-700" : "bg-white"} rounded-2xl shadow-xl p-8`}>
                            <div className="text-center mb-6">
                                <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${isDarkMode ? "bg-gray-700" : "bg-blue-100"
                                    }`}>
                                    <Users className="w-8 h-8 text-blue-600" />
                                </div>
                                <h2 className={`text-2xl font-bold mb-2 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
                                    Join a Meeting
                                </h2>
                                <p className={isDarkMode ? "text-gray-400" : "text-gray-600"}>
                                    Enter a meeting code to join an existing meeting
                                </p>
                            </div>

                            <div className="space-y-4">
                                <Input
                                    type="text"
                                    placeholder="ABC-1234-XYZ"
                                    value={meetingCode}
                                    onChange={handleMeetingCodeChange}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            handleJoinMeeting();
                                        }
                                    }}
                                    maxLength={12}
                                    autoComplete="off"
                                    spellCheck={false}
                                    className={`w-full px-4 py-2 border rounded-lg text-center text-lg font-mono tracking-wider focus:outline-hidden focus:ring-2 focus:ring-blue-500 ${isDarkMode
                                        ? "bg-gray-700 border-gray-600 text-white placeholder-gray-400"
                                        : "bg-white border-gray-300 text-gray-900"
                                        }`}
                                />
                                {error && <p className="text-red-600 text-sm text-center">{error}</p>}
                                <Button onClick={handleJoinMeeting} className="w-full" size="lg">
                                    Join Meeting
                                    <ArrowRight className="w-5 h-5 ml-2" />
                                </Button>
                            </div>
                        </div>

                        {/* Start New Meeting */}
                        <div className={`${isDarkMode ? "bg-gray-800 border border-gray-700" : "bg-white"} rounded-2xl shadow-xl p-8`}>
                            <div className="text-center mb-6">
                                <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${isDarkMode ? "bg-gray-700" : "bg-green-100"
                                    }`}>
                                    <Video className="w-8 h-8 text-green-600" />
                                </div>
                                <h2 className={`text-2xl font-bold mb-2 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
                                    Start New Meeting
                                </h2>
                                <p className={isDarkMode ? "text-gray-400" : "text-gray-600"}>
                                    Create a new meeting room and invite others
                                </p>
                            </div>

                            <Button
                                onClick={handleStartNewMeeting}
                                variant="secondary"
                                className="w-full"
                                size="lg"
                            >
                                Start Meeting Now
                                <ArrowRight className="w-5 h-5 ml-2" />
                            </Button>
                        </div>
                    </div>

                    {/* Quick Actions */}
                        <div className="mt-8 sm:mt-12">
                        <h3 className={`text-2xl font-bold mb-6 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
                            Quick Actions
                        </h3>
                        <div className="grid grid-cols-3 gap-2 sm:gap-4">
                            {quickActions.map((action, index) => (
                                <div
                                    key={index}
                                    onClick={action.comingSoon ? undefined : action.onClick}
                                    className={`${isDarkMode ? "bg-gray-800 border border-gray-700" : "bg-white"
                                        } rounded-xl p-3 sm:p-6 shadow-lg transition-shadow relative ${action.comingSoon
                                            ? 'opacity-60 cursor-not-allowed'
                                            : action.onClick
                                                ? 'hover:shadow-xl hover:scale-105 transition-transform cursor-pointer'
                                                : 'opacity-75 cursor-pointer'
                                        }`}
                                >
                                    {action.comingSoon && (
                                        <span className={`absolute top-3 right-3 text-xs font-semibold px-2 py-0.5 rounded-full ${isDarkMode ? "bg-purple-500/20 text-purple-300 border border-purple-500/30" : "bg-purple-100 text-purple-700"
                                            }`}>
                                            Coming Soon
                                        </span>
                                    )}
                                    <div className="mb-3">{action.icon}</div>
                                    <h4 className={`font-semibold mb-2 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
                                        {action.title}
                                    </h4>
                                    <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>
                                        {action.description}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </main>
            </div>
        </>
    );
};

export default MeetingEntryPage;