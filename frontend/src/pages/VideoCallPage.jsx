import { Video, VideoOff, Mic, Mic2, MicOff, Camera, PhoneOff, MessageSquare, Users, Monitor, MonitorOff, Copy, Volume2, VolumeX, UserPlus, Settings, Link2, WifiOff, Loader2, Shield, Lock, Unlock, UserX, Wifi, Hand, SmilePlus } from "lucide-react";
import Button from "../components/Button";
import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import io from "socket.io-client";
import { apiClient } from "../context/AuthContext";
import ChatPanel from "../components/ChatPanel";
import ConfirmModal from "../components/ConfirmModal";
import SEO from "../components/SEO";
import { useAuth } from "../context/AuthContext";
import { silence, black } from "../utils/mediaHelpers";
import ParticipantTile from "../components/ParticipantTile";

const server_url = import.meta.env.VITE_SERVER_URL;
const peerConfigConnections = {
    "iceServers": [
        { "urls": import.meta.env.VITE_STUN_URL_1 },
        { "urls": import.meta.env.VITE_STUN_URL_2 },
        { "urls": import.meta.env.VITE_STUN_URL_3 },
        { "urls": import.meta.env.VITE_STUN_URL_4 },
        { "urls": import.meta.env.VITE_STUN_URL_5 },
        // TURN server for users behind symmetric NATs/firewalls
        ...(import.meta.env.VITE_TURN_URL ? [{
            urls: import.meta.env.VITE_TURN_URL,
            username: import.meta.env.VITE_TURN_USERNAME,
            credential: import.meta.env.VITE_TURN_CREDENTIAL,
        }] : [])
    ]
}

const VideoCallPage = () => {
    const { meetingCode } = useParams();
    const { userData } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const socketRef = useRef();
    const localVideoRef = useRef();
    const screenVideoRef = useRef();
    const clientsRef = useRef([]);
    const peerCameraTracksRef = useRef({});
    const localStreamRef = useRef(null);
    const screenStreamRef = useRef(null);
    const isCallActiveRef = useRef(true);
    const connectionsRef = useRef({});
    const mediaReadyRef = useRef(false);
    const lastVideoDeviceRef = useRef('');
    const lastAudioSettingsRef = useRef('');

    // Get initial state from PreCallPage
    const initialState = location.state || {
        displayName: userData?.name || "User",
        video: userData?.video ?? true,
        audio: userData?.audio ?? true,
        isHost: userData?.isHost || false,
    };

    // Refs to avoid stale closures in socket handlers
    const videoRef = useRef(initialState.video);
    const audioRef = useRef(initialState.audio);
    const screenShareRef = useRef(false);

    // Device Permissions
    const [videoAvailable, setVideoAvailable] = useState(true);
    const [audioAvailable, setAudioAvailable] = useState(true);
    const [screenAvailable, setScreenAvailable] = useState(true);

    // User Toggles - Use local state, not initialState
    const [video, setVideo] = useState(initialState.video);
    const [audio, setAudio] = useState(initialState.audio);
    const [isSpeakerOn, setIsSpeakerOn] = useState(true);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
    const [screenShare, setScreenShare] = useState(false);

    // Audio Settings
    const [isMoreOpen, setIsMoreOpen] = useState(false);
    const [echoCancellation, setEchoCancellation] = useState(true);
    const [autoGainControl, setAutoGainControl] = useState(true);
    const [noiseSuppression, setNoiseSuppression] = useState(false);

    // Device Selection
    const [audioDevices, setAudioDevices] = useState([]);
    const [videoDevices, setVideoDevices] = useState([]);
    const [selectedAudioDevice, setSelectedAudioDevice] = useState('');
    const [selectedVideoDevice, setSelectedVideoDevice] = useState('');

    // UI States and Chat
    const [toastMessage, setToastMessage] = useState('');
    const [messages, setMessages] = useState([]);
    const [newMessages, setNewMessages] = useState(0);

    // Remote Participants and Screen Shares
    const [videos, setVideos] = useState([]);
    const [screenShares, setScreenShares] = useState([]);

    // Real participants data - Dynamically tracked from socket
    const [participants, setParticipants] = useState([]);

    // Timer
    const meetingStartTimeRef = useRef(null);
    const timerIntervalRef = useRef(null);
    const [elapsedTime, setElapsedTime] = useState("00:00:00");

    // Leave confirmation
    const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

    // Connection status
    const [connectionStatus, setConnectionStatus] = useState('connected');
    const [isJoining, setIsJoining] = useState(true);
    const joiningTimeoutRef = useRef(null);
    const isReconnectingRef = useRef(false);

    // Connection quality (#32)
    const [connectionQuality, setConnectionQuality] = useState({ quality: 'good', rtt: 0 });
    const statsIntervalRef = useRef(null);

    // Host controls (#34)
    const [waitingUsers, setWaitingUsers] = useState([]);

    // Meeting password/lock (#36)
    const [roomSettings, setRoomSettings] = useState({ hasPassword: false, isLocked: false });
    const [passwordInput, setPasswordInput] = useState('');

    // Responsive layout detection
    const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
    const [showPasswordDialog, setShowPasswordDialog] = useState(false);

    // Reactions & Hand Raise
    const [floatingReactions, setFloatingReactions] = useState({});
    const [isReactionPickerOpen, setIsReactionPickerOpen] = useState(false);
    const [myHandRaised, setMyHandRaised] = useState(false);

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

    // Meeting elapsed timer
    useEffect(() => {
        timerIntervalRef.current = setInterval(() => {
            if (!meetingStartTimeRef.current) return;
            const diff = Math.floor((Date.now() - meetingStartTimeRef.current) / 1000);
            const hrs = String(Math.floor(diff / 3600)).padStart(2, '0');
            const mins = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
            const secs = String(diff % 60).padStart(2, '0');
            setElapsedTime(`${hrs}:${mins}:${secs}`);
        }, 1000);

        return () => {
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        };
    }, []);

    // Warn before closing tab during active call and stop streams if closed
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            stopAllMediaStreams();
            e.preventDefault();
            e.returnValue = '';
        };

        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, []);

    // Reconnect when mobile tab/app returns to foreground
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState !== 'visible') return;
            if (!isCallActiveRef.current) return;

            // If socket is disconnected or doesn't exist, reconnect
            if (!socketRef.current?.connected) {
                setConnectionStatus('reconnecting');
                isReconnectingRef.current = true;

                if (socketRef.current) {
                    socketRef.current.removeAllListeners();
                    socketRef.current.disconnect();
                    socketRef.current = null;
                }

                connectToSocketServer();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, []);

    // Responsive layout: track window width for mobile detection
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 640);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Update current user's audio/video/screenShare state in participants when toggled
    useEffect(() => {
        // Keep refs in sync with state for use in socket handlers
        videoRef.current = video;
        audioRef.current = audio;
        screenShareRef.current = screenShare;

        // Update participants state
        setParticipants(prev =>
            prev.map(participant => {
                if (!participant.isMe) return participant;
                return { ...participant, audio, video, isScreenSharing: screenShare };
            })
        );
    }, [audio, video, screenShare]);

    // Trigger screen share only when screenShare transitions to true
    useEffect(() => {
        if (screenShare) {
            getDisplayMedia();
        }
    }, [screenShare]);

    // Sync remote participants' video and screenShare status with live track data
    useEffect(() => {
        setParticipants(prev =>
            prev.map(participant => {
                if (participant.isMe) return participant;

                // Find matching video stream
                const videoData = videos.find(v => v.socketId === participant.socketId);
                if (!videoData) return participant;

                // Check live video track status
                const videoTrack = videoData.stream?.getVideoTracks()?.[0];
                const hasVideo = videoTrack?.enabled && videoTrack?.readyState === 'live';

                // Check screen share status
                const isScreenSharing = screenShares.some(s => s.socketId === participant.socketId);

                // Only update if changed
                if (participant.video === hasVideo && participant.isScreenSharing === isScreenSharing) {
                    return participant;
                }

                return { ...participant, video: hasVideo, isScreenSharing };
            })
        );
    }, [videos, screenShares]);

    // Calculate layout based on screen shares and participants
    const layoutData = useMemo(() => {
        const TOTAL_SLOTS = 8;

        // Collect all screen shares (local + remote)
        const allScreenShares = [
            ...(screenShare ? [{
                id: 'my-screen',
                socketId: socketRef.current?.id,
                name: initialState.displayName,
                isMyScreen: true,
            }] : []),
            ...screenShares
        ];

        const screenCount = allScreenShares.length;
        const slotsForScreens = screenCount >= 3 ? screenCount : screenCount > 0 ? 6 : 0;
        const availableSlots = TOTAL_SLOTS - slotsForScreens;

        // Split participants: current user first, then video ON, then video OFF
        const currentUser = participants.find(p => p.isMe);
        const remoteWithVideo = participants.filter(p => !p.isMe && p.video);
        const remoteWithoutVideo = participants.filter(p => !p.isMe && !p.video);

        const videoOnParticipants = [...(currentUser ? [currentUser] : []), ...remoteWithVideo];
        const slotsAfterVideoOn = Math.max(0, availableSlots - videoOnParticipants.length);

        const needsOverflow = remoteWithoutVideo.length > slotsAfterVideoOn;
        const videoOffSlots = needsOverflow ? slotsAfterVideoOn - 1 : slotsAfterVideoOn;

        const visibleVideoOff = remoteWithoutVideo.slice(0, Math.max(0, videoOffSlots));
        const overflowCount = remoteWithoutVideo.length - visibleVideoOff.length;

        // Layout mode: 'grid' for screen shares, 'flex' for Google Meet style
        const count = participants.length;
        let gridClass;
        let layoutMode = 'flex'; // default Google Meet style

        if (screenCount > 0) {
            layoutMode = 'grid';
            gridClass = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 auto-rows-fr";
        } else {
            // Google Meet flex layout — computed via inline styles in render
            gridClass = "";
        }

        return {
            screenShares: allScreenShares,
            screenShareCount: screenCount,
            slotsForScreens,
            visibleVideoOnParticipants: videoOnParticipants,
            visibleVideoOffParticipants: visibleVideoOff,
            overflowCount,
            showOverflow: needsOverflow && overflowCount > 0,
            participantGridClass: gridClass,
            layoutMode,
            totalParticipantCount: count,
        };
    }, [screenShare, screenShares, participants, initialState.displayName, isMobile]);

    const stopAllMediaStreams = () => {
        isCallActiveRef.current = false;

        // Stop all local camera and microphone tracks
        if (localStreamRef.current) {
            try {
                localStreamRef.current.getTracks().forEach(track => {
                    track.stop();
                });
            } catch (e) { /* ignore */ }
            localStreamRef.current = null;
        }

        // Stop screen sharing tracks
        if (screenStreamRef.current) {
            try {
                screenStreamRef.current.getTracks().forEach(track => {
                    track.stop();
                });
            } catch (e) { /* ignore */ }
            screenStreamRef.current = null;
        }

        // Release hardware references from video elements
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = null;
        }
        if (screenVideoRef.current) {
            screenVideoRef.current.srcObject = null;
        }
    };

    // Initialize permissions and socket on mount
    useEffect(() => {
        isCallActiveRef.current = true;
        getPermissions();

        return () => {
            stopAllMediaStreams();
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
            if (joiningTimeoutRef.current) clearTimeout(joiningTimeoutRef.current);
            Object.values(connectionsRef.current).forEach(pc => pc.close());
            connectionsRef.current = {};
            if (socketRef.current) {
                socketRef.current.removeAllListeners();
                socketRef.current.disconnect();
            }
        };
    }, []);

    // Sync local stream to video element when it becomes available
    // (e.g., when video is toggled ON and the <video> element is freshly mounted)
    useEffect(() => {
        if (localVideoRef.current && localStreamRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }
    }, [participants, video]);

    const getDisplayMedia = () => {
        if (screenShare && navigator.mediaDevices?.getDisplayMedia) {
            navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
                .then(getDisplayMediaSuccess)
                .catch(err => {
                    setScreenShare(false);
                });
        } else if (screenShare) {
            setScreenShare(false);
        }
    }

    const getDisplayMediaSuccess = (stream) => {
        if (!isCallActiveRef.current) {
            stream.getTracks().forEach(t => t.stop());
            return;
        }

        // Stop existing & store new
        screenStreamRef.current?.getTracks()?.forEach(t => t.stop());
        screenStreamRef.current = stream;
        if (screenVideoRef.current) screenVideoRef.current.srcObject = stream;

        const screenTrack = stream.getVideoTracks()[0];
        if (!screenTrack) return;

        // Add to all peers & renegotiate
        Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
            if (peerId === socketRef.current?.id) return;
            try {
                pc.addTrack(screenTrack, stream);
                pc.createOffer()
                    .then(desc => pc.setLocalDescription(desc))
                    .then(() => socketRef.current?.emit('signal', peerId, JSON.stringify({ sdp: pc.localDescription })))
                    .catch(() => { });
            } catch { }
        });

        // Notify server
        socketRef.current?.emit('screen-share-toggle', true, initialState.displayName);

        // Handle stop (via browser UI or track end)
        const onEnded = () => {
            setScreenShare(false);
            screenStreamRef.current = null;
            socketRef.current?.emit('screen-share-toggle', false);
        };
        stream.getTracks().forEach(t => t.onended = onEnded);
    };

    const getPermissions = async () => {
        // Check if mediaDevices API is available
        if (!navigator.mediaDevices?.getUserMedia) {
            setVideoAvailable(false);
            setAudioAvailable(false);
            setVideo(false);
            setAudio(false);
            setScreenAvailable(false);
            return;
        }

        // If PreCallPage already probed device availability, trust it and skip
        // the hardware-activating getUserMedia check (avoids brief LED flash).
        let videoOk, audioOk;

        if (initialState.videoAvailable !== undefined && initialState.audioAvailable !== undefined) {
            videoOk = initialState.videoAvailable;
            audioOk = initialState.audioAvailable;
        } else {
            // Fallback: probe devices (e.g. direct URL access without PreCallPage)
            const checkDevice = async (constraint) => {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia(constraint);
                    stream.getTracks().forEach(track => track.stop());
                    return true;
                } catch {
                    return false;
                }
            };

            [videoOk, audioOk] = await Promise.all([
                checkDevice({ video: true }),
                checkDevice({
                    audio: {
                        echoCancellation,
                        autoGainControl,
                        noiseSuppression,
                    }
                })
            ]);
        }

        // Update availability states
        setVideoAvailable(videoOk);
        setAudioAvailable(audioOk);
        if (!videoOk) setVideo(false);
        if (!audioOk) setAudio(false);
        setScreenAvailable(!!navigator.mediaDevices?.getDisplayMedia);

        // Get real media stream BEFORE connecting to socket.
        // Only acquire the tracks the user actually wants ON from PreCallPage.
        // For tracks the user turned off, use black/silence dummies so the
        // camera/mic hardware is not activated (LED stays off).
        const wantVideo = !!(initialState.video && videoOk);
        const wantAudio = !!(initialState.audio && audioOk);

        if (wantVideo || wantAudio) {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: wantVideo ? (videoOk ? true : false) : false,
                    audio: wantAudio ? (audioOk ? { echoCancellation, autoGainControl, noiseSuppression } : false) : false,
                });

                // Add dummy tracks for the ones the user doesn't want
                if (!wantVideo) stream.addTrack(black());
                if (!wantAudio) stream.addTrack(silence());

                localStreamRef.current = stream;
                if (localVideoRef.current) localVideoRef.current.srcObject = stream;
            } catch (e) {
                // Will fall back to black+silence in user-joined handler
                if (import.meta.env.DEV) console.warn('Initial getUserMedia failed:', e);
            }
        } else {
            // Both off — use a fully dummy stream
            const dummyStream = new MediaStream([black(), silence()]);
            localStreamRef.current = dummyStream;
            if (localVideoRef.current) localVideoRef.current.srcObject = dummyStream;
        }

        mediaReadyRef.current = true;
        connectToSocketServer();
    };

    // Enumerate available media devices
    const enumerateDevices = async () => {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const audioInputs = devices.filter(d => d.kind === 'audioinput');
            const videoInputs = devices.filter(d => d.kind === 'videoinput');

            setAudioDevices(audioInputs);
            setVideoDevices(videoInputs);

            // Set default selected devices if not already set
            if (!selectedAudioDevice && audioInputs.length > 0) {
                setSelectedAudioDevice(audioInputs[0].deviceId);
            }
            if (!selectedVideoDevice && videoInputs.length > 0) {
                setSelectedVideoDevice(videoInputs[0].deviceId);
            }
        } catch (e) {
            if (import.meta.env.DEV) console.warn('Failed to enumerate devices:', e);
        }
    };

    // Enumerate devices when More panel opens
    useEffect(() => {
        if (isMoreOpen) {
            enumerateDevices();
        }
    }, [isMoreOpen]);

    // Handle device change
    const handleAudioDeviceChange = (deviceId) => {
        setSelectedAudioDevice(deviceId);
    };

    const handleVideoDeviceChange = (deviceId) => {
        setSelectedVideoDevice(deviceId);
    };

    const getUserMedia = () => {
        // Skip if getPermissions already obtained the initial stream
        // (this prevents the useEffect from racing with getPermissions on mount)
        if (!mediaReadyRef.current) return;

        const wantVideo = !!(video && videoAvailable);
        const wantAudio = !!(audio && audioAvailable);

        if (!navigator.mediaDevices?.getUserMedia) return;

        const stream = localStreamRef.current;
        if (!stream) return;

        const screenTrack = screenStreamRef.current?.getVideoTracks()[0];

        // Detect device/settings changes to force re-acquisition of live tracks
        const currentAudioKey = `${selectedAudioDevice}|${echoCancellation}|${autoGainControl}|${noiseSuppression}`;
        const audioSettingsChanged = lastAudioSettingsRef.current && lastAudioSettingsRef.current !== currentAudioKey;
        const videoDeviceChanged = lastVideoDeviceRef.current && lastVideoDeviceRef.current !== selectedVideoDevice;

        // --- Re-acquire video only if device changed while video is on ---
        if (wantVideo && videoDeviceChanged) {
            lastVideoDeviceRef.current = selectedVideoDevice;
            const videoConstraints = selectedVideoDevice ? { deviceId: { exact: selectedVideoDevice } } : true;
            navigator.mediaDevices.getUserMedia({ video: videoConstraints })
                .then(vs => {
                    if (!isCallActiveRef.current) { vs.getTracks().forEach(t => t.stop()); return; }
                    const newTrack = vs.getVideoTracks()[0];
                    stream.getVideoTracks().forEach(t => { t.stop(); stream.removeTrack(t); });
                    stream.addTrack(newTrack);

                    Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
                        if (peerId === socketRef.current?.id) return;
                        const videoSender = pc.getSenders().find(s => s.track?.kind === 'video' && s.track !== screenTrack);
                        if (videoSender) videoSender.replaceTrack(newTrack).catch(() => { });
                    });

                    newTrack.onended = () => { setVideo(false); };
                    if (localVideoRef.current) {
                        localVideoRef.current.srcObject = null;
                        localVideoRef.current.srcObject = stream;
                    }
                })
                .catch(() => { setVideoAvailable(false); setVideo(false); });
        }

        // --- Re-acquire audio only if device/settings changed while audio is on ---
        if (wantAudio && audioSettingsChanged) {
            lastAudioSettingsRef.current = currentAudioKey;
            const audioConstraints = {
                deviceId: selectedAudioDevice ? { exact: selectedAudioDevice } : undefined,
                echoCancellation,
                autoGainControl,
                noiseSuppression,
            };
            navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
                .then(as => {
                    if (!isCallActiveRef.current) { as.getTracks().forEach(t => t.stop()); return; }
                    const newTrack = as.getAudioTracks()[0];
                    stream.getAudioTracks().forEach(t => { t.stop(); stream.removeTrack(t); });
                    stream.addTrack(newTrack);

                    Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
                        if (peerId === socketRef.current?.id) return;
                        const audioSender = pc.getSenders().find(s => s.track?.kind === 'audio');
                        if (audioSender) audioSender.replaceTrack(newTrack).catch(() => { });
                    });

                    newTrack.onended = () => { setAudio(false); };
                })
                .catch(() => { setAudioAvailable(false); setAudio(false); });
        }
    };

    // Only run getUserMedia for device/settings changes (toggles are handled inline)
    useEffect(() => {
        getUserMedia();
    }, [echoCancellation, autoGainControl, noiseSuppression, selectedAudioDevice, selectedVideoDevice]);

    const gotMessageFromServer = (fromId, message) => {
        if (fromId === socketRef.current?.id) return;

        const pc = connectionsRef.current[fromId];
        if (!pc) return;

        const signal = JSON.parse(message);

        // Handle SDP (offer/answer)
        if (signal.sdp) {
            const state = pc.signalingState;
            const isOffer = signal.sdp.type === 'offer';
            const isAnswer = signal.sdp.type === 'answer';

            const canHandleOffer = isOffer && (state === 'stable' || state === 'have-remote-offer');
            const canHandleAnswer = isAnswer && state === 'have-local-offer';

            if (canHandleOffer) {
                pc.setRemoteDescription(new RTCSessionDescription(signal.sdp))
                    .then(() => pc.createAnswer())
                    .then(desc => pc.setLocalDescription(desc))
                    .then(() => socketRef.current.emit('signal', fromId, JSON.stringify({ sdp: pc.localDescription })))
                    .catch(() => { });
            } else if (canHandleAnswer) {
                pc.setRemoteDescription(new RTCSessionDescription(signal.sdp)).catch(() => { });
            }
        }

        // Handle ICE candidate
        if (signal.ice) {
            pc.addIceCandidate(new RTCIceCandidate(signal.ice)).catch(() => { });
        }
    };

    const connectToSocketServer = () => {
        if (socketRef.current?.connected) return;

        socketRef.current?.disconnect();

        // Build socket auth: JWT token for registered users, name+id for guests
        const token = localStorage.getItem('token');
        const savedUser = JSON.parse(localStorage.getItem('userData') || '{}');
        const socketAuth = token
            ? { token }
            : { guestName: savedUser.name, guestId: savedUser.id };

        socketRef.current = io.connect(server_url, {
            secure: window.location.protocol === "https:",
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 10000,
            timeout: 15000,
            auth: socketAuth,
        });
        socketRef.current.on('signal', gotMessageFromServer);

        // Connection status tracking
        socketRef.current.on('disconnect', () => {
            setConnectionStatus('reconnecting');
        });

        socketRef.current.io.on('reconnect_attempt', () => {
            setConnectionStatus('reconnecting');
        });

        socketRef.current.io.on('reconnect_failed', () => {
            setConnectionStatus('disconnected');
        });

        socketRef.current.on('connect', () => {
            setConnectionStatus('connected');
            const socket = socketRef.current;
            const myId = socket?.id;

            // Start meeting timer
            if (!meetingStartTimeRef.current) {
                meetingStartTimeRef.current = Date.now();
            }

            socket.emit('join-call', {
                roomUrl: meetingCode,
                userName: initialState.displayName,
                userRole: initialState.isHost ? 'host' : 'participant',
                video: videoRef.current, audio: audioRef.current,
            });

            const token = localStorage.getItem('token');
            if (token && meetingCode) {
                apiClient.post(`/v1/users/history`, {
                    meeting_code: meetingCode
                }, {
                    headers: { Authorization: `Bearer ${token}` }
                }).catch(err => { if (import.meta.env.DEV) console.log('Failed to save meeting to history:', err); });
            }

            // Update current user with socket ID
            setParticipants(prev => prev.map(p =>
                p.isMe ? { ...p, id: myId, socketId: myId } : p
            ));

            // Remove old listeners before re-registering to prevent
            // duplicates accumulating on socket reconnects
            socket.off('chat-message');
            socket.off('user-started-screen-share');
            socket.off('user-stopped-screen-share');
            socket.off('user-media-state-changed');
            socket.off('user-left');
            socket.off('user-joined');
            socket.off('force-mute');
            socket.off('force-kick');
            socket.off('waiting-room-update');
            socket.off('room-settings-update');
            socket.off('join-rejected');
            socket.off('room-expired');
            socket.off('reaction');
            socket.off('hand-toggled');

            // If join is rejected (user bypassed waiting room), go back
            socket.on('join-rejected', () => {
                setToastMessage('You were not admitted to this meeting');
                setTimeout(() => {
                    handleEndCall();
                    navigate(`/pre-call/${meetingCode}`, { replace: true });
                }, 1500);
            });

            // Room expired after 6 hours
            socket.on('room-expired', () => {
                setToastMessage('This meeting has ended — 6 hour limit reached');
                setTimeout(() => {
                    handleEndCall();
                    navigate('/meeting-entry', { replace: true });
                }, 2000);
            });

            socket.on('chat-message', addMessage);

            socket.on('user-started-screen-share', (socketId, sharerName) => {
                setScreenShares(prev => prev.some(s => s.socketId === socketId) ? prev : [
                    ...prev,
                    { id: `screen-${socketId}`, socketId, name: sharerName, isMyScreen: false, stream: null }
                ]);
            });

            socket.on('user-stopped-screen-share', (socketId) => {
                setScreenShares(prev => prev.filter(s => s.socketId !== socketId));
            });

            socket.on('user-media-state-changed', (socketId, { video, audio }) => {
                setParticipants(prev => prev.map(p =>
                    p.socketId === socketId ? { ...p, video, audio } : p
                ));
                const client = clientsRef.current.find(c => c.socketId === socketId);
                if (client) Object.assign(client, { video, audio });
            });

            socket.on('user-left', (id) => {
                setParticipants(prev => prev.filter(p => p.socketId !== id));
                setScreenShares(prev => prev.filter(s => s.socketId !== id));
                setVideos(prev => prev.filter(v => v.socketId !== id));
                delete peerCameraTracksRef.current[id];
                clientsRef.current = clientsRef.current.filter(c => c.socketId !== id);
                connectionsRef.current[id]?.close();
                delete connectionsRef.current[id];
            });

            socket.on('user-joined', (id, clients) => {
                setIsJoining(false);
                clientsRef.current = clients;

                // Update participants list
                setParticipants(prev => {
                    const currentUser = prev.find(p => p.isMe);
                    return clients.map(client => {
                        if (client.socketId === myId) {
                            return currentUser || {
                                id: myId, socketId: myId, name: client.userName,
                                isHost: client.userRole === 'host',
                                audio: audioRef.current, video: videoRef.current, isScreenSharing: screenShareRef.current, isMe: true
                            };
                        }
                        const existing = prev.find(p => p.socketId === client.socketId);
                        return {
                            id: client.socketId, socketId: client.socketId, name: client.userName,
                            isHost: client.userRole === 'host', audio: client.audio, video: client.video,
                            isScreenSharing: existing?.isScreenSharing || false, isMe: false
                        };
                    });
                });

                // Setup peer connections for each remote client
                clients.forEach(({ socketId: peerId }) => {
                    if (peerId === myId || connectionsRef.current[peerId]) return;

                    const pc = connectionsRef.current[peerId] = new RTCPeerConnection(peerConfigConnections);

                    pc.onicecandidate = (e) => {
                        if (e.candidate) socket.emit('signal', peerId, JSON.stringify({ ice: e.candidate }));
                    };

                    pc.ontrack = (event) => {
                        const { track } = event;
                        const { kind, label } = track;

                        // Helper to update or create video entry
                        const updateVideos = (newTrack, isAudio = false) => {
                            setVideos(prev => {
                                const existing = prev.find(v => v.socketId === peerId);
                                if (existing) {
                                    const tracks = [...existing.stream.getTracks()];
                                    if (!isAudio) {
                                        // For video: keep existing audio tracks
                                        existing.stream.getAudioTracks().forEach(t => tracks.includes(t) || tracks.push(t));
                                    }
                                    return prev.map(v => v.socketId === peerId
                                        ? { ...v, stream: new MediaStream(isAudio ? [...tracks, newTrack] : [newTrack, ...existing.stream.getAudioTracks()]) }
                                        : v
                                    );
                                }
                                return [...prev, {
                                    socketId: peerId,
                                    stream: new MediaStream([newTrack]),
                                    autoplay: true,
                                    playsinline: true
                                }];
                            });
                        };

                        // Handle AUDIO tracks
                        if (kind === 'audio') {
                            updateVideos(track, true);
                            return;
                        }

                        // Handle VIDEO tracks only
                        if (kind !== 'video') return;

                        const isScreenTrack = ['screen', 'display', 'window', 'monitor']
                            .some(k => label.toLowerCase().includes(k))
                            || label.startsWith('screen:')
                            || peerCameraTracksRef.current[peerId] !== undefined;

                        if (isScreenTrack) {
                            const userName = clients.find(c => c.socketId === peerId)?.userName
                                || `User ${peerId.substring(0, 4)}`;

                            setScreenShares(prev => {
                                const entry = { id: `screen-${peerId}`, socketId: peerId, name: userName, stream: new MediaStream([track]) };
                                const exists = prev.find(s => s.socketId === peerId);
                                return exists
                                    ? prev.map(s => s.socketId === peerId ? { ...s, ...entry } : s)
                                    : [...prev, entry];
                            });

                            track.onended = () => setScreenShares(prev => prev.filter(s => s.socketId !== peerId));
                        } else {
                            peerCameraTracksRef.current[peerId] = track;
                            updateVideos(track);
                        }
                    };

                    // Add local tracks (create black+silence if no stream)
                    if (!localStreamRef.current) {
                        localStreamRef.current = new MediaStream([black(), silence()]);
                    }
                    localStreamRef.current.getTracks().forEach(t => pc.addTrack(t, localStreamRef.current));

                    // Add screen track if sharing
                    const screenTrack = screenStreamRef.current?.getVideoTracks()[0];
                    if (screenTrack) pc.addTrack(screenTrack, screenStreamRef.current);
                });

                // If I just joined, send offers to all peers
                if (id === myId) {
                    Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
                        if (peerId === myId) return;
                        pc.createOffer()
                            .then(desc => pc.setLocalDescription(desc))
                            .then(() => socket.emit('signal', peerId, JSON.stringify({ sdp: pc.localDescription })))
                            .catch(() => { });
                    });
                }
            });

            // --- Phase 4: Host controls listeners (#34) ---
            socket.on('force-mute', () => {
                localStreamRef.current?.getAudioTracks().forEach(t => t.enabled = false);
                setAudio(false);
                socketRef.current?.emit('update-media-state', { video: videoRef.current, audio: false });
                setToastMessage('Host muted you');
                setTimeout(() => setToastMessage(''), 3000);
            });

            socket.on('force-kick', () => {
                setToastMessage('You were removed by the host');
                setTimeout(() => {
                    handleEndCall();
                }, 1500);
            });

            // --- Phase 4: Waiting room listeners (#35) ---
            socket.on('waiting-room-update', (users) => {
                setWaitingUsers(users || []);
            });

            // --- Phase 4: Room settings listeners (#36) ---
            socket.on('room-settings-update', (settings) => {
                setRoomSettings(settings);
            });

            // --- Reactions & Hand Raise listeners ---
            socket.on('reaction', ({ socketId, emoji }) => {
                const key = socketId + '-' + Date.now();
                setFloatingReactions(prev => ({ ...prev, [key]: { socketId, emoji } }));
                setTimeout(() => {
                    setFloatingReactions(prev => {
                        const copy = { ...prev };
                        delete copy[key];
                        return copy;
                    });
                }, 3000);
            });

            socket.on('hand-toggled', ({ socketId, handRaised }) => {
                if (socketId === socketRef.current?.id) {
                    setMyHandRaised(handRaised);
                }
                setParticipants(prev => prev.map(p =>
                    p.socketId === socketId ? { ...p, handRaised } : p
                ));
            });
        });
    };

    const toggleVideo = () => {
        const newVideo = !video;
        const stream = localStreamRef.current;
        const screenTrack = screenStreamRef.current?.getVideoTracks()[0];

        if (!newVideo) {
            // Turning camera OFF: stop real video tracks to release hardware (camera light off),
            // then replace with a black dummy track in all peer connections.
            const blackTrack = black();
            stream?.getVideoTracks().forEach(t => {
                t.stop();
                stream.removeTrack(t);
            });
            stream?.addTrack(blackTrack);

            // Replace in peer connections so remote side gets black frame
            Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
                if (peerId === socketRef.current?.id) return;
                const senders = pc.getSenders();
                const videoSender = senders.find(s => s.track?.kind === 'video' && s.track !== screenTrack);
                if (videoSender) videoSender.replaceTrack(blackTrack).catch(() => { });
            });
        } else {
            // Turning camera ON: acquire real video track immediately
            const videoConstraints = selectedVideoDevice ? { deviceId: { exact: selectedVideoDevice } } : true;
            navigator.mediaDevices.getUserMedia({ video: videoConstraints })
                .then(vs => {
                    if (!isCallActiveRef.current) { vs.getTracks().forEach(t => t.stop()); return; }
                    const newTrack = vs.getVideoTracks()[0];
                    // Remove dummy video tracks from local stream
                    stream?.getVideoTracks().forEach(t => { t.stop(); stream.removeTrack(t); });
                    stream?.addTrack(newTrack);

                    // Replace in peer connections
                    Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
                        if (peerId === socketRef.current?.id) return;
                        const videoSender = pc.getSenders().find(s => s.track?.kind === 'video' && s.track !== screenTrack);
                        if (videoSender) videoSender.replaceTrack(newTrack).catch(() => { });
                    });

                    newTrack.onended = () => { setVideo(false); };
                    // Force re-attach so the video element picks up the new track
                    if (localVideoRef.current) {
                        localVideoRef.current.srcObject = null;
                        localVideoRef.current.srcObject = stream;
                    }
                })
                .catch(() => { setVideoAvailable(false); setVideo(false); });
        }

        setVideo(newVideo);
        videoRef.current = newVideo;
        socketRef.current?.emit('update-media-state', { video: newVideo, audio });
    };

    const toggleAudio = () => {
        const newAudio = !audio;
        const stream = localStreamRef.current;

        if (!newAudio) {
            // Turning mic OFF: stop real audio tracks to release hardware,
            // then replace with a silent dummy track in peer connections.
            const silentTrack = silence();
            stream?.getAudioTracks().forEach(t => {
                t.stop();
                stream.removeTrack(t);
            });
            stream?.addTrack(silentTrack);

            Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
                if (peerId === socketRef.current?.id) return;
                const senders = pc.getSenders();
                const audioSender = senders.find(s => s.track?.kind === 'audio');
                if (audioSender) audioSender.replaceTrack(silentTrack).catch(() => { });
            });
        } else {
            // Turning mic ON: acquire real audio track immediately
            const audioConstraints = {
                deviceId: selectedAudioDevice ? { exact: selectedAudioDevice } : undefined,
                echoCancellation,
                autoGainControl,
                noiseSuppression,
            };
            navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
                .then(as => {
                    if (!isCallActiveRef.current) { as.getTracks().forEach(t => t.stop()); return; }
                    const newTrack = as.getAudioTracks()[0];
                    stream?.getAudioTracks().forEach(t => { t.stop(); stream.removeTrack(t); });
                    stream?.addTrack(newTrack);

                    Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
                        if (peerId === socketRef.current?.id) return;
                        const audioSender = pc.getSenders().find(s => s.track?.kind === 'audio');
                        if (audioSender) audioSender.replaceTrack(newTrack).catch(() => { });
                    });

                    newTrack.onended = () => { setAudio(false); };
                })
                .catch(() => { setAudioAvailable(false); setAudio(false); });
        }

        setAudio(newAudio);
        audioRef.current = newAudio;
        socketRef.current?.emit('update-media-state', { video, audio: newAudio });
    };

    const toggleScreenShare = () => {
        if (!screenShare) {
            setScreenShare(true);
            return;
        }

        // Stop sharing - remove screen track from all peers
        const screenTrack = screenStreamRef.current?.getVideoTracks()[0];
        Object.entries(connectionsRef.current).forEach(([peerId, pc]) => {
            if (peerId === socketRef.current?.id) return;
            const sender = pc.getSenders().find(s => s.track === screenTrack);
            if (sender) pc.removeTrack(sender);
        });

        // Cleanup
        screenStreamRef.current?.getTracks().forEach(t => t.stop());
        if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
        screenStreamRef.current = null;
        setScreenShare(false);
        socketRef.current?.emit('screen-share-toggle', false);
    };

    const toggleSpeaker = () => {
        const newSpeakerState = !isSpeakerOn;
        setIsSpeakerOn(newSpeakerState);

        // Mute/unmute all remote video elements
        document.querySelectorAll('video').forEach(video => {
            // Skip local video (which is already muted)
            if (video === localVideoRef.current || video === screenVideoRef.current) return;
            video.muted = !newSpeakerState;
        });
    };

    const toggleChat = () => {
        const willOpen = !isChatOpen;
        setIsChatOpen(willOpen);
        if (willOpen) setNewMessages(0);
    };

    const toggleParticipants = () => {
        setIsParticipantsOpen(!isParticipantsOpen);
    };

    const toggleMore = () => {
        setIsMoreOpen(!isMoreOpen);
    };

    // --- Connection Quality Monitoring (#32) ---
    useEffect(() => {
        statsIntervalRef.current = setInterval(() => {
            const pcs = Object.values(connectionsRef.current);
            if (pcs.length === 0) return;
            // Use the first peer connection to measure quality
            const pc = pcs[0];
            if (!pc || pc.connectionState === 'closed') return;
            pc.getStats().then(stats => {
                let rtt = 0;
                let packetLoss = 0;
                stats.forEach(report => {
                    // Try candidate-pair first (most reliable when available)
                    if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.currentRoundTripTime) {
                        rtt = Math.round(report.currentRoundTripTime * 1000);
                    }
                    // Fallback: remote-inbound-rtp has roundTripTime
                    if (report.type === 'remote-inbound-rtp' && report.roundTripTime && rtt === 0) {
                        rtt = Math.round(report.roundTripTime * 1000);
                    }
                    if (report.type === 'inbound-rtp' && report.kind === 'video') {
                        const lost = report.packetsLost || 0;
                        const received = report.packetsReceived || 1;
                        packetLoss = Math.round((lost / (lost + received)) * 100);
                    }
                });
                let quality = 'good';
                if (rtt > 300 || packetLoss > 5) quality = 'poor';
                else if (rtt > 150 || packetLoss > 2) quality = 'fair';
                setConnectionQuality({ quality, rtt });
            }).catch(() => { });
        }, 3000);

        return () => {
            if (statsIntervalRef.current) clearInterval(statsIntervalRef.current);
        };
    }, []);

    // --- Host Action Handlers (#34) ---
    const handleMuteParticipant = (targetSocketId) => {
        socketRef.current?.emit('mute-participant', { targetSocketId });
        setToastMessage('Participant muted');
        setTimeout(() => setToastMessage(''), 2000);
    };

    const handleKickParticipant = (targetSocketId) => {
        socketRef.current?.emit('kick-participant', { targetSocketId });
        setToastMessage('Participant removed');
        setTimeout(() => setToastMessage(''), 2000);
    };

    // --- Waiting Room Handlers (#35) ---
    const handleAdmitUser = (targetSocketId) => {
        socketRef.current?.emit('admit-user', { targetSocketId, roomUrl: meetingCode });
    };

    const handleRejectUser = (targetSocketId) => {
        socketRef.current?.emit('reject-user', { targetSocketId, roomUrl: meetingCode });
    };

    // --- Room Password/Lock Handlers (#36) ---
    const handleSetPassword = () => {
        socketRef.current?.emit('set-room-password', { password: passwordInput });
        setShowPasswordDialog(false);
        setToastMessage(passwordInput ? 'Meeting password set' : 'Meeting password removed');
        setPasswordInput('');
        setTimeout(() => setToastMessage(''), 2000);
    };

    const handleToggleLock = () => {
        socketRef.current?.emit('toggle-room-lock');
        setToastMessage(roomSettings.isLocked ? 'Meeting unlocked' : 'Meeting locked');
        setTimeout(() => setToastMessage(''), 2000);
    };

    // Helper: get the latest floating reaction for a participant
    const getFloatingReaction = (socketId) => {
        const entries = Object.entries(floatingReactions).filter(([, r]) => r.socketId === socketId);
        if (entries.length === 0) return null;
        const [key, reaction] = entries[entries.length - 1];
        return { id: key, emoji: reaction.emoji };
    };

    // --- Reaction & Hand Raise Handlers ---
    const REACTION_EMOJIS = ['👍', '👏', '😂', '❤️', '🎉', '🤔', '😢', '🔥'];

    const handleSendReaction = (emoji) => {
        socketRef.current?.emit('send-reaction', { emoji });
        setIsReactionPickerOpen(false);
    };

    const handleToggleHand = () => {
        socketRef.current?.emit('toggle-hand');
    };

    const handleEndCall = () => {
        // Stop all media tracks immediately
        stopAllMediaStreams();

        // Clear timer
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        if (statsIntervalRef.current) clearInterval(statsIntervalRef.current);

        // Close all peer connections
        Object.values(connectionsRef.current).forEach(pc => pc.close());
        connectionsRef.current = {};

        // Disconnect socket
        socketRef.current?.disconnect();

        navigate("/");
    };

    const addMessage = (data, sender, socketIdSender) => {
        if (socketIdSender === socketRef.current?.id) return;
        setMessages(prev => [...prev, {
            id: Date.now() + socketIdSender,
            senderName: sender,
            message: data,
            timestamp: new Date()
        }]);
        setNewMessages(newMessages => newMessages + 1);
    };

    const handleSendMessage = (message) => {
        if (!socketRef.current || !message.trim()) return;
        socketRef.current.emit('chat-message', message, initialState.displayName);
        setMessages(prev => [...prev, {
            id: Date.now().toString(),
            senderName: initialState.displayName,
            message,
            timestamp: new Date()
        }]);
    };

    const copyMeetingCode = () => {
        if (meetingCode) {
            navigator.clipboard.writeText(meetingCode);
            setToastMessage('Meeting code copied!');
            setTimeout(() => setToastMessage(''), 2000);
        }
    };

    const copyMeetingLink = () => {
        const link = `${window.location.origin}/pre-call/${meetingCode}`;
        navigator.clipboard.writeText(link);
        setToastMessage('Meeting link copied!');
        setTimeout(() => setToastMessage(''), 2000);
    };

    const handleManualReconnect = () => {
        setConnectionStatus('reconnecting');
        socketRef.current?.removeAllListeners();
        socketRef.current?.disconnect();
        socketRef.current = null;
        connectToSocketServer();
    };

    const getInitials = (name) => {
        return name?.charAt(0).toUpperCase() || "U";
    };

    const participantCount = participants.length;
    const participantText = participantCount === 1 ? "participant" : "participants";

    const getGridClasses = () => {
        const { screenShareCount, participantGridClass, layoutMode } = layoutData;
        if (layoutMode === 'grid') {
            if (screenShareCount >= 1) {
                return "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 auto-rows-fr";
            }
            return participantGridClass;
        }
        // flex mode — no grid classes needed, handled by inline wrapper
        return "";
    };

    const getParticipantVideoElement = (participant) => {
        if (participant.isMe) {
            return (
                <video ref={localVideoRef} autoPlay muted playsInline
                    style={{ transform: "scaleX(-1)", WebkitTransform: "scaleX(-1)" }}
                    className="w-full h-full object-contain bg-black"
                />
            );
        }

        const videoData = videos.find(v => v.socketId === participant.socketId);
        if (!videoData?.stream) return null;
        return (
            <video
                key={`video-${participant.socketId}`}
                autoPlay
                playsInline
                muted={!isSpeakerOn}
                ref={(videoElement) => {
                    if (videoElement && videoElement.srcObject !== videoData.stream) {
                        videoElement.srcObject = videoData.stream;
                    }
                }}
                style={{ transform: "scaleX(-1)", WebkitTransform: "scaleX(-1)" }}
                className="w-full h-full object-contain bg-black"
            />
        );
    };

    return (
        <>
            <SEO
                title={`Meeting - ${meetingCode}`}
                description="You're in a QuickMeet video call. Enjoy HD video, screen sharing, and real-time chat."
                path={`/${meetingCode}`}
                noIndex={true}
            />
            <div className="h-[100dvh] bg-gray-900 flex flex-col">
                {/* Loading overlay while connecting */}
                {isJoining && (
                    <div className="absolute inset-0 z-50 bg-gray-900 flex flex-col items-center justify-center">
                        <Loader2 className="w-12 h-12 text-blue-500 animate-spin mb-4" />
                        <p className="text-white text-lg font-medium">Joining meeting...</p>
                        <p className="text-gray-400 text-sm mt-2">Setting up your connection</p>
                    </div>
                )}
                {/* Header */}
                <header className="bg-gray-800 px-2 sm:px-4 py-2 sm:py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
                        <h1 className="text-white font-semibold text-sm sm:text-base shrink-0">Meeting</h1>
                        <span className="text-gray-400 text-xs sm:text-sm font-mono bg-gray-700/50 px-1.5 sm:px-2 py-0.5 rounded hidden md:inline">
                            {elapsedTime}
                        </span>
                        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                            <span className="text-gray-300 text-xs sm:text-sm font-mono truncate max-w-[80px] sm:max-w-none">
                                {meetingCode}
                            </span>
                            <Button
                                onClick={copyMeetingCode}
                                variant="primary"
                                size="sm"
                                aria-label="Copy meeting code"
                                className="!text-gray-300 !text-white !hover:!bg-blue-600 p-1 transition-all duration-200 hover:scale-110 active:scale-95 focus-visible:outline-hidden !outline-hidden !ring-0 !ring-offset-0 shrink-0"
                            >
                                <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </Button>
                            <Button
                                onClick={copyMeetingLink}
                                variant="primary"
                                size="sm"
                                aria-label="Copy meeting invite link"
                                className="!text-gray-300 !text-white !hover:!bg-blue-600 p-1 transition-all duration-200 hover:scale-110 active:scale-95 focus-visible:outline-hidden !outline-hidden !ring-0 !ring-offset-0 hidden sm:flex shrink-0"
                                title="Copy meeting invite link"
                            >
                                <Link2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </Button>
                        </div>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                        {/* Connection Quality Indicator (#32) */}
                        <div className="flex items-center gap-1 mr-0.5 sm:mr-1" title={`RTT: ${connectionQuality.rtt}ms - ${connectionQuality.quality}`}>
                            <span className={`w-2 h-2 rounded-full ${connectionQuality.quality === 'good' ? 'bg-green-400' :
                                    connectionQuality.quality === 'fair' ? 'bg-yellow-400' : 'bg-red-400'
                                }`} />
                            <span className={`text-xs font-mono hidden sm:inline ${connectionQuality.quality === 'good' ? 'text-green-400' :
                                    connectionQuality.quality === 'fair' ? 'text-yellow-400' : 'text-red-400'
                                }`}>
                                {connectionQuality.rtt}ms
                            </span>
                        </div>
                        {roomSettings.isLocked && (
                            <Lock className="w-3.5 h-3.5 text-yellow-400" title="Meeting locked" />
                        )}
                        <span className="text-gray-300 text-xs sm:text-sm whitespace-nowrap">
                            {participantCount} <span className="hidden sm:inline">{participantText}</span>
                        </span>
                        <Button
                            onClick={toggleParticipants}
                            variant="primary"
                            size="sm"
                            aria-label="Toggle participants panel"
                            className="!text-gray-300 !text-white !hover:!bg-blue-600 p-1 transition-all duration-200 hover:scale-110 active:scale-95 focus-visible:outline-hidden !outline-hidden !ring-0 !ring-offset-0"
                        >
                            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </Button>
                    </div>
                </header>

                {/* Connection Status Bar */}
                {connectionStatus !== 'connected' && (
                    <div role="alert" aria-live="assertive" className={`px-4 py-2 flex items-center justify-center space-x-2 text-sm font-medium ${connectionStatus === 'reconnecting'
                        ? 'bg-yellow-600/90 text-white'
                        : 'bg-red-600/90 text-white'
                        }`}>
                        {connectionStatus === 'reconnecting' ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Reconnecting...</span>
                            </>
                        ) : (
                            <>
                                <WifiOff className="w-4 h-4" />
                                <span>Connection lost</span>
                                <button
                                    onClick={handleManualReconnect}
                                    className="ml-2 px-3 py-1 text-sm border border-white/30 rounded hover:bg-white/10 transition-colors"
                                >
                                    Reconnect
                                </button>
                            </>
                        )}
                    </div>
                )}

                {/* Toast Notification (#37 — aria-live) */}
                {toastMessage && (
                    <div role="status" aria-live="polite" className="fixed top-14 sm:top-20 left-1/2 transform -translate-x-1/2 bg-gradient-to-r from-green-500 to-emerald-600 text-white px-4 py-2 sm:px-6 sm:py-3 rounded-lg shadow-2xl z-50 flex items-center space-x-2 transition-all duration-300 ease-in-out animate-bounce-in max-w-[90vw]">
                        <div className="bg-white rounded-full p-1">
                            <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                        </div>
                        <span className="font-medium">{toastMessage}</span>
                    </div>
                )}

                {/* Main Content */}
                <div className="flex-1 flex overflow-hidden">
                    <div className={`flex-1 relative`}>
                        <div className="h-full p-2 sm:p-4 pb-16 sm:pb-20 md:pb-24 overflow-y-auto md:overflow-hidden">
                            {layoutData.layoutMode === 'grid' ? (
                                /* Screen share mode — CSS grid layout */
                                <div className={`${getGridClasses()} min-h-full md:h-full`}>
                                    {layoutData.screenShares.map((share, index) => (
                                        <div
                                            key={`screen-${share.id}-${index}`}
                                            className={`relative bg-gray-800 rounded-lg overflow-hidden min-h-[140px] sm:min-h-[200px] ${layoutData.screenShareCount === 1
                                                ? "lg:col-span-3 lg:row-span-2"
                                                : layoutData.screenShareCount === 2 && index < 2
                                                    ? "lg:col-span-3"
                                                    : ""
                                                }`}
                                        >
                                            {share.isMyScreen ? (
                                                <video
                                                    ref={screenVideoRef}
                                                    autoPlay
                                                    muted
                                                    playsInline
                                                    className="w-full h-full object-contain bg-black"
                                                />
                                            ) : (
                                                <video
                                                    autoPlay
                                                    playsInline
                                                    ref={(videoElement) => {
                                                        if (videoElement && share.stream && videoElement.srcObject !== share.stream) {
                                                            videoElement.srcObject = share.stream;
                                                        }
                                                    }}
                                                    className="w-full h-full object-contain bg-black"
                                                />
                                            )}

                                            <div className="absolute bottom-1 left-1 sm:bottom-2 sm:left-2 bg-black/70 text-white px-2 py-0.5 sm:px-3 sm:py-1 rounded text-xs sm:text-sm flex items-center gap-1 sm:gap-2">
                                                <Monitor className="w-3 h-3 sm:w-4 sm:h-4" />
                                                <span className="truncate max-w-[100px] sm:max-w-none">{share.name}'s Screen</span>
                                            </div>
                                        </div>
                                    ))}

                                    {layoutData.visibleVideoOnParticipants.map((participant) => (
                                        <ParticipantTile
                                            key={`participant-on-${participant.id}`}
                                            participant={participant}
                                            spanClass=""
                                            getParticipantVideoElement={getParticipantVideoElement}
                                            getInitials={getInitials}
                                            isVideoOn={true}
                                            floatingReaction={getFloatingReaction(participant.socketId)}
                                        />
                                    ))}

                                    {layoutData.visibleVideoOffParticipants.map((participant) => (
                                        <ParticipantTile
                                            key={`participant-off-${participant.id}`}
                                            participant={participant}
                                            spanClass=""
                                            getParticipantVideoElement={getParticipantVideoElement}
                                            getInitials={getInitials}
                                            isVideoOn={false}
                                            floatingReaction={getFloatingReaction(participant.socketId)}
                                        />
                                    ))}

                                    {layoutData.showOverflow && (
                                        <div
                                            key="overflow-indicator"
                                            onClick={toggleParticipants}
                                            className="relative bg-gray-800 rounded-lg overflow-hidden cursor-pointer hover:bg-gray-700 transition-colors min-h-[120px] sm:min-h-[180px] md:min-h-0"
                                        >
                                            <div className="w-full h-full flex flex-col items-center justify-center">
                                                <UserPlus className="w-8 h-8 sm:w-12 sm:h-12 text-gray-400 mb-2 sm:mb-3" />
                                                <span className="text-2xl sm:text-4xl font-bold text-white mb-1 sm:mb-2">
                                                    +{layoutData.overflowCount}
                                                </span>
                                                <span className="text-sm text-gray-300">
                                                    More Participants
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* Google Meet style layout — row-based flex with centered last row */
                                (() => {
                                    const allTiles = [
                                        ...layoutData.visibleVideoOnParticipants.map(p => ({ type: 'on', participant: p })),
                                        ...layoutData.visibleVideoOffParticipants.map(p => ({ type: 'off', participant: p })),
                                        ...(layoutData.showOverflow ? [{ type: 'overflow' }] : []),
                                    ];
                                    const total = allTiles.length;

                                    // Google Meet column pattern — fewer cols on mobile
                                    let cols;
                                    if (isMobile) {
                                        cols = total <= 2 ? 1 : 2;
                                    } else {
                                        if (total <= 1) cols = 1;
                                        else if (total <= 4) cols = 2;
                                        else if (total <= 9) cols = 3;
                                        else cols = 4;
                                    }

                                    const rows = Math.ceil(total / cols);
                                    const gap = isMobile ? 4 : 8;

                                    // Split tiles into rows for centering the last row
                                    const tileRows = [];
                                    for (let r = 0; r < rows; r++) {
                                        tileRows.push(allTiles.slice(r * cols, r * cols + cols));
                                    }

                                    return (
                                        <div
                                            className="flex flex-col justify-center h-full w-full"
                                            style={{ gap: `${gap}px` }}
                                        >
                                            {tileRows.map((row, rowIndex) => (
                                                <div
                                                    key={`row-${rowIndex}`}
                                                    className="flex justify-center items-center"
                                                    style={{
                                                        gap: `${gap}px`,
                                                        height: `calc((100% - ${(rows - 1) * gap}px) / ${rows})`,
                                                    }}
                                                >
                                                    {row.map((tile) => {
                                                        const tileStyle = {
                                                            width: `calc((100% - ${(cols - 1) * gap}px) / ${cols})`,
                                                            maxWidth: `calc((100% - ${(cols - 1) * gap}px) / ${cols})`,
                                                            height: '100%',
                                                        };

                                                        if (tile.type === 'overflow') {
                                                            return (
                                                                <div
                                                                    key="overflow-indicator"
                                                                    onClick={toggleParticipants}
                                                                    className="relative bg-gray-800 rounded-xl overflow-hidden cursor-pointer hover:bg-gray-700 transition-colors"
                                                                    style={tileStyle}
                                                                >
                                                                    <div className="w-full h-full flex flex-col items-center justify-center">
                                                                        <UserPlus className="w-8 h-8 sm:w-12 sm:h-12 text-gray-400 mb-2 sm:mb-3" />
                                                                        <span className="text-2xl sm:text-4xl font-bold text-white mb-1 sm:mb-2">
                                                                            +{layoutData.overflowCount}
                                                                        </span>
                                                                        <span className="text-sm text-gray-300">
                                                                            More Participants
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            );
                                                        }

                                                        return (
                                                            <ParticipantTile
                                                                key={`participant-${tile.type}-${tile.participant.id}`}
                                                                participant={tile.participant}
                                                                spanClass=""
                                                                tileStyle={tileStyle}
                                                                getParticipantVideoElement={getParticipantVideoElement}
                                                                getInitials={getInitials}
                                                                isVideoOn={tile.type === 'on'}
                                                                floatingReaction={getFloatingReaction(tile.participant.socketId)}
                                                            />
                                                        );
                                                    })}
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })()
                            )}
                        </div>

                        {/* Controls */}
                        <div className="absolute bottom-2 sm:bottom-4 md:bottom-6 left-1/2 transform -translate-x-1/2 flex items-center gap-1 sm:gap-2 md:gap-4 bg-gray-800/95 backdrop-blur-sm rounded-full px-2 py-1.5 sm:px-3 sm:py-2 md:px-6 md:py-3 shadow-2xl z-20 max-w-[96vw]">
                            <Button
                                onClick={toggleAudio}
                                variant={audio ? "ghost" : "danger"}
                                aria-label={audio ? "Mute microphone" : "Unmute microphone"}
                                className={`rounded-full !p-2 sm:!p-2.5 md:!p-3 ${audio ? "hover:bg-gray-700" : ""}`}
                            >
                                {audio ? (
                                    <Mic className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                ) : (
                                    <MicOff className="w-4 h-4 sm:w-5 sm:h-5" />
                                )}
                            </Button>

                            <Button
                                onClick={toggleVideo}
                                variant={video ? "ghost" : "danger"}
                                aria-label={video ? "Turn off camera" : "Turn on camera"}
                                className={`rounded-full !p-2 sm:!p-2.5 md:!p-3 ${video ? "hover:bg-gray-700" : ""}`}
                            >
                                {video ? (
                                    <Video className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                ) : (
                                    <VideoOff className="w-4 h-4 sm:w-5 sm:h-5" />
                                )}
                            </Button>

                            <Button
                                onClick={toggleSpeaker}
                                variant={isSpeakerOn ? "ghost" : "danger"}
                                aria-label={isSpeakerOn ? "Mute speaker" : "Unmute speaker"}
                                className="rounded-full !p-2 sm:!p-2.5 md:!p-3 hover:bg-gray-700">
                                {isSpeakerOn ? (
                                    <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                ) : (
                                    <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                )}
                            </Button>

                            <Button
                                onClick={toggleScreenShare}
                                variant={screenShare ? "danger" : "ghost"}
                                aria-label={screenShare ? "Stop screen sharing" : "Share screen"}
                                className="rounded-full !p-2 sm:!p-2.5 md:!p-3 hover:bg-gray-700 hidden sm:flex">
                                {screenShare ? (
                                    <MonitorOff className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                ) : (
                                    <Monitor className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                )}
                            </Button>

                            <Button
                                onClick={toggleChat}
                                variant={isChatOpen ? "danger" : "ghost"}
                                aria-label={isChatOpen ? "Close chat" : "Open chat"}
                                className="rounded-full !p-2 sm:!p-2.5 md:!p-3 hover:bg-gray-700 relative">
                                <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                {newMessages > 0 && !isChatOpen && (
                                    <span className="absolute -top-0.5 -right-0.5 sm:top-0 sm:right-0 md:top-1 md:right-1 w-2.5 h-2.5 sm:w-3 sm:h-3 bg-red-500 rounded-full"></span>
                                )}
                            </Button>


                            {/* Reaction Picker */}
                            <div className="relative">
                                <Button
                                    onClick={() => setIsReactionPickerOpen(!isReactionPickerOpen)}
                                    variant={isReactionPickerOpen ? "danger" : "ghost"}
                                    aria-label={isReactionPickerOpen ? "Close reactions" : "Open reactions"}
                                    className="rounded-full !p-2 sm:!p-2.5 md:!p-3 hover:bg-gray-700 hidden sm:flex">
                                    <SmilePlus className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                                </Button>
                                {isReactionPickerOpen && (
                                    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-gray-700 rounded-xl p-2 shadow-2xl flex gap-1 z-30">
                                        {REACTION_EMOJIS.map((emoji) => (
                                            <button
                                                key={emoji}
                                                onClick={() => handleSendReaction(emoji)}
                                                className="text-xl sm:text-2xl hover:bg-gray-600 rounded-lg p-1.5 sm:p-2 transition-colors"
                                                aria-label={"Send " + emoji + " reaction"}
                                            >
                                                {emoji}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Hand Raise */}
                            <Button
                                onClick={handleToggleHand}
                                variant={myHandRaised ? "secondary" : "ghost"}
                                aria-label={myHandRaised ? "Lower hand" : "Raise hand"}
                                className={"rounded-full !p-2 sm:!p-2.5 md:!p-3 hidden sm:flex " + (myHandRaised ? "" : "hover:bg-gray-700")}>
                                <Hand className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                            </Button>
                            <Button
                                onClick={toggleMore}
                                variant={isMoreOpen ? "danger" : "ghost"}
                                aria-label={isMoreOpen ? "Close settings" : "Open settings"}
                                className="rounded-full !p-2 sm:!p-2.5 md:!p-3 hover:bg-gray-700">
                                <Settings className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                            </Button>

                            <Button
                                onClick={() => setShowLeaveConfirm(true)}
                                variant="danger"
                                aria-label="Leave meeting"
                                className="rounded-full !p-2 sm:!p-2.5 md:!p-3">
                                <PhoneOff className="w-4 h-4 sm:w-5 sm:h-5" />
                            </Button>
                        </div>
                    </div>

                    {/* Floating Chat Panel - Full screen on mobile, sidebar on desktop */}
                    {isChatOpen && (
                        <div className="fixed inset-0 sm:inset-4 md:inset-auto md:right-4 md:bottom-24 md:top-20 md:w-96 z-50 bg-gray-800 sm:rounded-xl shadow-2xl border-0 sm:border border-gray-700 overflow-hidden">
                            <ChatPanel
                                isOpen={true}
                                onClose={() => setIsChatOpen(false)}
                                messages={messages}
                                onSendMessage={handleSendMessage}
                                currentUserName={initialState.displayName}
                            />
                        </div>
                    )}
                </div>

                {/* Participants Panel — dark mode with host controls (#26, #34, #35) */}
                {isParticipantsOpen && (
                    <div className="fixed inset-x-2 top-14 sm:inset-x-auto sm:right-4 sm:top-16 sm:w-72 bg-gray-800 rounded-lg shadow-2xl z-50 max-h-[70vh] sm:max-h-[28rem] overflow-y-auto border border-gray-700">
                        <div className="p-4 border-b border-gray-700">
                            <h3 className="font-semibold text-white">
                                Participants ({participantCount})
                            </h3>
                        </div>

                        {/* Waiting Room Section - Host only (#35) */}
                        {initialState.isHost && waitingUsers.length > 0 && (
                            <div className="p-3 border-b border-gray-700 bg-yellow-900/20">
                                <p className="text-xs font-semibold text-yellow-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                                    <Shield className="w-3.5 h-3.5" />
                                    Waiting Room ({waitingUsers.length})
                                </p>
                                {waitingUsers.map((user) => (
                                    <div key={`waiting-${user.socketId}`} className="flex items-center justify-between p-2 rounded hover:bg-gray-700/50">
                                        <div className="flex items-center space-x-2">
                                            <div className="w-7 h-7 bg-yellow-600 rounded-full flex items-center justify-center">
                                                <span className="text-xs font-bold text-white">{getInitials(user.userName)}</span>
                                            </div>
                                            <span className="text-sm text-white">{user.userName}</span>
                                        </div>
                                        <div className="flex space-x-1">
                                            <button
                                                onClick={() => handleAdmitUser(user.socketId)}
                                                className="px-2 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700 transition-colors"
                                            >
                                                Admit
                                            </button>
                                            <button
                                                onClick={() => handleRejectUser(user.socketId)}
                                                className="px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                                            >
                                                Deny
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="p-2">
                            {participants.map((participant) => (
                                <div
                                    key={`panel-${participant.id}`}
                                    className="flex items-center space-x-3 p-2 hover:bg-gray-700 rounded">
                                    <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                                        <span className="text-sm font-bold text-white">
                                            {getInitials(participant.name)}
                                        </span>
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-white truncate">
                                            {participant.name}
                                            {participant.isMe && " (You)"}
                                            {participant.isHost && (
                                                <span className="text-xs text-blue-400 ml-1">
                                                    (Host)
                                                </span>
                                            )}
                                        </p>
                                    </div>

                                    <div className="flex items-center space-x-1">
                                        {!participant.audio && (
                                            <MicOff className="w-4 h-4 text-red-400" />
                                        )}
                                        {!participant.video && (
                                            <VideoOff className="w-4 h-4 text-gray-400" />
                                        )}
                                        {participant.handRaised && (
                                            <Hand className="w-4 h-4 text-yellow-400 animate-pulse" title="Hand raised" />
                                        )}
                                        {/* Host controls — only show for other participants */}
                                        {initialState.isHost && !participant.isMe && (
                                            <>
                                                <button
                                                    onClick={() => handleMuteParticipant(participant.socketId)}
                                                    className="p-1 hover:bg-gray-600 rounded transition-colors"
                                                    title="Mute participant"
                                                >
                                                    <MicOff className="w-3.5 h-3.5 text-yellow-400" />
                                                </button>
                                                <button
                                                    onClick={() => handleKickParticipant(participant.socketId)}
                                                    className="p-1 hover:bg-gray-600 rounded transition-colors"
                                                    title="Remove participant"
                                                >
                                                    <UserX className="w-3.5 h-3.5 text-red-400" />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* More Settings Panel */}
                {isMoreOpen && (
                    <div className="fixed left-1/2 transform -translate-x-1/2 bottom-16 sm:bottom-24 md:bottom-28 w-[calc(100%-1rem)] sm:w-80 max-w-sm bg-gray-800 rounded-lg shadow-2xl z-50 border border-gray-700 max-h-[60vh] sm:max-h-[70vh] overflow-y-auto">
                        <div className="p-3 sm:p-4 border-b border-gray-700">
                            <h3 className="font-semibold text-white flex items-center gap-2 text-sm sm:text-base">
                                <Settings className="w-4 h-4" />
                                Settings
                            </h3>
                        </div>

                        <div className="p-3 sm:p-4 space-y-4 sm:space-y-5">
                            {/* Device Selection Section */}
                            <div className="space-y-2 sm:space-y-3">
                                <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider">Device Selection</p>

                                {/* Camera Selection */}
                                <div className="space-y-1 sm:space-y-1.5">
                                    <label className="text-xs sm:text-sm font-medium text-white flex items-center gap-2">
                                        <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-green-400 shrink-0" />
                                        <span className="truncate">Camera</span>
                                    </label>
                                    <select
                                        value={selectedVideoDevice}
                                        onChange={(e) => handleVideoDeviceChange(e.target.value)}
                                        className="w-full bg-gray-700 text-white text-xs sm:text-sm rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 border border-gray-600 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-transparent appearance-none bg-[url('data:image/svg+xml;charset=UTF-8,%3csvg%20xmlns%3d%22http%3a%2f%2fwww.w3.org%2f2000%2fsvg%22%20viewBox%3d%220%200%2024%2024%22%20fill%3d%22none%22%20stroke%3d%22white%22%20stroke-width%3d%222%22%20stroke-linecap%3d%22round%22%20stroke-linejoin%3d%22round%22%3e%3cpolyline%20points%3d%226%209%2012%2015%2018%209%22%3e%3c%2fpolyline%3e%3c%2fsvg%3e')] bg-[length:1rem] bg-[right_0.5rem_center] bg-no-repeat pr-8"
                                        title={videoDevices.find(d => d.deviceId === selectedVideoDevice)?.label || 'Select camera'}
                                    >
                                        {videoDevices.length === 0 ? (
                                            <option value="">No cameras found</option>
                                        ) : (
                                            videoDevices.map((device, index) => {
                                                const label = device.label || `Camera ${index + 1}`;
                                                // Truncate long labels for better display
                                                const displayLabel = label.length > 35 ? label.substring(0, 32) + '...' : label;
                                                return (
                                                    <option key={device.deviceId} value={device.deviceId} title={label}>
                                                        {displayLabel}
                                                    </option>
                                                );
                                            })
                                        )}
                                    </select>
                                </div>

                                {/* Microphone Selection */}
                                <div className="space-y-1 sm:space-y-1.5">
                                    <label className="text-xs sm:text-sm font-medium text-white flex items-center gap-2">
                                        <Mic2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400 shrink-0" />
                                        <span className="truncate">Microphone</span>
                                    </label>
                                    <select
                                        value={selectedAudioDevice}
                                        onChange={(e) => handleAudioDeviceChange(e.target.value)}
                                        className="w-full bg-gray-700 text-white text-xs sm:text-sm rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 border border-gray-600 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-transparent appearance-none bg-[url('data:image/svg+xml;charset=UTF-8,%3csvg%20xmlns%3d%22http%3a%2f%2fwww.w3.org%2f2000%2fsvg%22%20viewBox%3d%220%200%2024%2024%22%20fill%3d%22none%22%20stroke%3d%22white%22%20stroke-width%3d%222%22%20stroke-linecap%3d%22round%22%20stroke-linejoin%3d%22round%22%3e%3cpolyline%20points%3d%226%209%2012%2015%2018%209%22%3e%3c%2fpolyline%3e%3c%2fsvg%3e')] bg-[length:1rem] bg-[right_0.5rem_center] bg-no-repeat pr-8"
                                        title={audioDevices.find(d => d.deviceId === selectedAudioDevice)?.label || 'Select microphone'}
                                    >
                                        {audioDevices.length === 0 ? (
                                            <option value="">No microphones found</option>
                                        ) : (
                                            audioDevices.map((device, index) => {
                                                const label = device.label || `Microphone ${index + 1}`;
                                                // Truncate long labels for better display
                                                const displayLabel = label.length > 35 ? label.substring(0, 32) + '...' : label;
                                                return (
                                                    <option key={device.deviceId} value={device.deviceId} title={label}>
                                                        {displayLabel}
                                                    </option>
                                                );
                                            })
                                        )}
                                    </select>
                                </div>
                            </div>

                            {/* Divider */}
                            <div className="border-t border-gray-700"></div>

                            {/* Audio Processing Section */}
                            <div className="space-y-2 sm:space-y-3">
                                <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider">Audio Processing</p>

                                {/* Echo Cancellation */}
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs sm:text-sm font-medium text-white truncate">Echo Cancellation</p>
                                        <p className="text-[10px] sm:text-xs text-gray-400 truncate">Remove echo from audio</p>
                                    </div>
                                    <button
                                        onClick={() => setEchoCancellation(!echoCancellation)}
                                        role="switch"
                                        aria-checked={echoCancellation}
                                        aria-label="Echo Cancellation"
                                        className={`relative w-10 sm:w-11 h-5 sm:h-6 rounded-full transition-colors shrink-0 ${echoCancellation ? 'bg-blue-600' : 'bg-gray-600'
                                            }`}
                                    >
                                        <span
                                            className={`absolute top-0.5 left-0.5 w-4 sm:w-5 h-4 sm:h-5 bg-white rounded-full transition-transform ${echoCancellation ? 'translate-x-5' : 'translate-x-0'
                                                }`}
                                        />
                                    </button>
                                </div>

                                {/* Auto Gain Control */}
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs sm:text-sm font-medium text-white truncate">Auto Gain Control</p>
                                        <p className="text-[10px] sm:text-xs text-gray-400 truncate">Auto-adjust mic volume</p>
                                    </div>
                                    <button
                                        onClick={() => setAutoGainControl(!autoGainControl)}
                                        role="switch"
                                        aria-checked={autoGainControl}
                                        aria-label="Auto Gain Control"
                                        className={`relative w-10 sm:w-11 h-5 sm:h-6 rounded-full transition-colors shrink-0 ${autoGainControl ? 'bg-blue-600' : 'bg-gray-600'
                                            }`}
                                    >
                                        <span
                                            className={`absolute top-0.5 left-0.5 w-4 sm:w-5 h-4 sm:h-5 bg-white rounded-full transition-transform ${autoGainControl ? 'translate-x-5' : 'translate-x-0'
                                                }`}
                                        />
                                    </button>
                                </div>

                                {/* Noise Suppression */}
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs sm:text-sm font-medium text-white truncate">Noise Suppression</p>
                                        <p className="text-[10px] sm:text-xs text-gray-400 truncate">Filter background noise</p>
                                    </div>
                                    <button
                                        onClick={() => setNoiseSuppression(!noiseSuppression)}
                                        role="switch"
                                        aria-checked={noiseSuppression}
                                        aria-label="Noise Suppression"
                                        className={`relative w-10 sm:w-11 h-5 sm:h-6 rounded-full transition-colors shrink-0 ${noiseSuppression ? 'bg-blue-600' : 'bg-gray-600'
                                            }`}
                                    >
                                        <span
                                            className={`absolute top-0.5 left-0.5 w-4 sm:w-5 h-4 sm:h-5 bg-white rounded-full transition-transform ${noiseSuppression ? 'translate-x-5' : 'translate-x-0'
                                                }`}
                                        />
                                    </button>
                                </div>
                            </div>

                            {/* Host Controls Section (#36) */}
                            {initialState.isHost && (
                                <>
                                    {/* Divider */}
                                    <div className="border-t border-gray-700"></div>

                                    <div className="space-y-2 sm:space-y-3">
                                        <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider">Host Controls</p>

                                        {/* Lock Meeting */}
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs sm:text-sm font-medium text-white truncate">Lock Meeting</p>
                                                <p className="text-[10px] sm:text-xs text-gray-400 truncate">Prevent new participants</p>
                                            </div>
                                            <button
                                                onClick={handleToggleLock}
                                                role="switch"
                                                aria-checked={roomSettings.isLocked}
                                                aria-label="Lock Meeting"
                                                className={`relative w-10 sm:w-11 h-5 sm:h-6 rounded-full transition-colors shrink-0 ${roomSettings.isLocked ? 'bg-red-600' : 'bg-gray-600'
                                                    }`}
                                            >
                                                <span
                                                    className={`absolute top-0.5 left-0.5 w-4 sm:w-5 h-4 sm:h-5 bg-white rounded-full transition-transform ${roomSettings.isLocked ? 'translate-x-5' : 'translate-x-0'
                                                        }`}
                                                />
                                            </button>
                                        </div>

                                        {/* Set Password */}
                                        <div className="space-y-1.5">
                                            <p className="text-xs sm:text-sm font-medium text-white flex items-center gap-2">
                                                <Lock className="w-3.5 h-3.5 text-yellow-400" />
                                                Meeting Password
                                            </p>
                                            {showPasswordDialog ? (
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        value={passwordInput}
                                                        onChange={(e) => setPasswordInput(e.target.value)}
                                                        placeholder="Enter password"
                                                        className="flex-1 bg-gray-700 text-white text-xs rounded px-2 py-1.5 border border-gray-600 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                                                    />
                                                    <button onClick={handleSetPassword} className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700">Set</button>
                                                    <button onClick={() => { setShowPasswordDialog(false); setPasswordInput(''); }} className="px-2 py-1 text-xs bg-gray-600 text-white rounded hover:bg-gray-500">Cancel</button>
                                                </div>
                                            ) : (
                                                <button
                                                    onClick={() => setShowPasswordDialog(true)}
                                                    className="w-full text-left text-xs text-gray-300 bg-gray-700 rounded px-3 py-2 hover:bg-gray-600 transition-colors"
                                                >
                                                    {roomSettings.hasPassword ? '●●●● (Change)' : 'No password set — Click to add'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* Leave Meeting Confirmation Modal */}
                <ConfirmModal
                    isOpen={showLeaveConfirm}
                    title="Leave Meeting?"
                    message="Are you sure you want to leave this meeting? You can rejoin later using the same meeting code."
                    confirmText="Leave"
                    cancelText="Cancel"
                    onConfirm={handleEndCall}
                    onCancel={() => setShowLeaveConfirm(false)}
                />
            </div>
        </>
    );
};

export default VideoCallPage;
