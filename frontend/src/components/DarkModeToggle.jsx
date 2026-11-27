import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const DarkModeToggle = () => {
    const { isDarkMode, toggleDarkMode } = useTheme();

    return (
        <button
            onClick={toggleDarkMode}
            className={`relative inline-flex items-center w-[60px] h-[30px] rounded-full cursor-pointer transition-colors duration-300 p-[3px] ${
                isDarkMode ? 'bg-blue-500' : 'bg-gray-300'
            }`}
            role="switch"
            aria-checked={isDarkMode}
            aria-label="Toggle dark mode"
        >
            <span
                className={`absolute w-6 h-6 bg-white rounded-full flex items-center justify-center transition-transform duration-300 shadow-md ${
                    isDarkMode ? 'translate-x-[30px]' : 'translate-x-0'
                }`}
            >
                {isDarkMode ? (
                    <Moon className="w-3.5 h-3.5 text-blue-500" />
                ) : (
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                )}
            </span>
        </button>
    );
};

export default DarkModeToggle;
