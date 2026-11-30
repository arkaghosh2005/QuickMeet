import React, { useState, useEffect } from 'react';
import { MicOff, Hand } from 'lucide-react';

const ParticipantTile = React.memo(({
    participant,
    spanClass,
    tileStyle,
    getParticipantVideoElement,
    getInitials,
    isVideoOn,
    floatingReaction,
}) => {
    // Animate floating reaction — show for 2 seconds then fade
    const [visibleReaction, setVisibleReaction] = useState(null);
    const reactionId = floatingReaction?.id;
    const reactionEmoji = floatingReaction?.emoji;

    useEffect(() => {
        if (!reactionId) {
            setVisibleReaction(null);
            return;
        }
        setVisibleReaction({ id: reactionId, emoji: reactionEmoji });
        const timer = setTimeout(() => setVisibleReaction(null), 2000);
        return () => clearTimeout(timer);
    }, [reactionId, reactionEmoji]);

    return (
        <div
            className={`relative bg-gray-800 rounded-xl overflow-hidden ${!tileStyle ? 'min-h-[120px] sm:min-h-[180px] md:min-h-0' : ''} ${spanClass}`}
            style={tileStyle || {}}
        >
            {/* Always render the <video> element so audio keeps playing even
                when video is off. Hide it visually and overlay the avatar. */}
            <div className="w-full h-full relative">
                {/* Video element — hidden when video is off, but stays in DOM for audio */}
                <div className={isVideoOn && participant.video ? "w-full h-full" : "w-0 h-0 overflow-hidden absolute"}>
                    {getParticipantVideoElement(participant)}
                </div>

                {/* Avatar overlay — shown when video is off */}
                {!(isVideoOn && participant.video) && (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-700 to-gray-800">
                        <div className={`${isVideoOn ? 'w-16 h-16 sm:w-24 sm:h-24' : 'w-14 h-14 sm:w-20 sm:h-20'} bg-gray-600 rounded-full flex items-center justify-center`}>
                            <span className="text-xl sm:text-2xl font-bold text-white">
                                {getInitials(participant.name)}
                            </span>
                        </div>
                    </div>
                )}
            </div>

            {/* Floating Reaction Animation */}
            {visibleReaction && (
                <div
                    key={visibleReaction.id}
                    className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
                >
                    <span className="text-5xl sm:text-6xl animate-reaction-drop opacity-90 drop-shadow-lg">
                        {visibleReaction.emoji}
                    </span>
                </div>
            )}

            <div className="absolute bottom-1 left-1 sm:bottom-2 sm:left-2 bg-black/50 text-white px-1.5 py-0.5 sm:px-2 sm:py-1 rounded text-xs sm:text-sm max-w-[calc(100%-0.5rem)] truncate">
                {participant.name}
                {participant.isMe && " (You)"}
                {participant.isHost && (
                    <span className="ml-1 text-xs text-blue-400">
                        (Host)
                    </span>
                )}
            </div>

            {/* Hand Raised Indicator */}
            {participant.handRaised && (
                <div className="absolute top-1 left-1 sm:top-2 sm:left-2 bg-yellow-500 rounded-full p-1 sm:p-1.5 animate-pulse">
                    <Hand className="w-3 h-3 sm:w-4 sm:h-4 text-white" />
                </div>
            )}

            {!participant.audio && (
                <div className="absolute top-1 right-1 sm:top-2 sm:right-2 bg-red-600 rounded-full p-1 sm:p-1.5">
                    <MicOff className="w-3 h-3 sm:w-4 sm:h-4 text-white" />
                </div>
            )}
        </div>
    );
}, (prev, next) => {
    // Shallow compare tileStyle objects
    const sameStyle = prev.tileStyle === next.tileStyle || (
        prev.tileStyle && next.tileStyle
        && prev.tileStyle.width === next.tileStyle.width
        && prev.tileStyle.maxWidth === next.tileStyle.maxWidth
        && prev.tileStyle.height === next.tileStyle.height
    );

    return prev.participant.id === next.participant.id
        && prev.participant.video === next.participant.video
        && prev.participant.audio === next.participant.audio
        && prev.participant.name === next.participant.name
        && prev.participant.isMe === next.participant.isMe
        && prev.participant.isHost === next.participant.isHost
        && prev.participant.handRaised === next.participant.handRaised
        && prev.spanClass === next.spanClass
        && prev.isVideoOn === next.isVideoOn
        && prev.floatingReaction?.id === next.floatingReaction?.id
        && prev.floatingReaction?.emoji === next.floatingReaction?.emoji
        && sameStyle;
});

ParticipantTile.displayName = 'ParticipantTile';

export default ParticipantTile;
