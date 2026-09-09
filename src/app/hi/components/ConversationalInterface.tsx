"use client";

import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from "react";
import { Message } from "@/types";
import { motion, AnimatePresence } from "framer-motion";
import { processUserMessage, processModificationRequest, saveDemoIntake } from "../actions";
import { ProgramDisplay } from "@/app/components/ProgramDisplay";
import { GeneratingProgramTransition } from "./GeneratingProgramTransition";
import { DataReviewTransition } from "./DataReviewTransition";
import { Program, IntakeFormData } from "@/types";
import { SAMPLE_PROFILES } from "@/utils/sampleUserPersonas";
import { User } from "@prisma/client";
import { getRandomWelcomeMessage } from "../utils/welcomeMessages";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createAnonUser, getUser } from "@/lib/actions/user";
import { v4 as uuidv4 } from "uuid";
import exampleProgram from '../utils/example.json';
import { ConversationalIntakeRef } from './ConversationalIntakeContainer';
import { sendGTMEvent } from "@next/third-parties/google";
import { useStreamingGeneration, GenerationProgress } from "@/hooks/useStreamingGeneration";
import { convertToIntakeFormat } from "@/utils/formatters";
import { clearWelcomeData } from "@/components/ClaimWelcomeBanner";
import { toast } from "sonner";

// Quick start prompts for new users
const QUICK_PROMPTS = [
  { label: 'Lose weight', message: "I want to lose weight and get in better shape. Looking for something I can stick with." },
  { label: 'Build muscle', message: "I want to build muscle and get stronger. I can train 4-5 days per week." },
  { label: 'Get stronger', message: "I want to focus on building strength. Interested in compound lifts and progressive overload." },
  { label: 'General fitness', message: "I just want to get healthier and more fit overall. Not sure where to start." },
];

// DIY navigation links - secondary options for users who want to self-serve
const DIY_CARDS = [
  { label: 'Browse templates', href: '/templates', description: 'Browse templates or start from scratch' },
  { label: 'I have a program', href: '/create', description: 'Import your existing workout plan' },
];

// Add type for example program phase
interface ExamplePhase {
  phase: number;
  bodyComposition: {
    bodyFatPercentage: number;
    muscleMassDistribution: string;
  };
  nutrition: {
    dailyCalories: number;
    macros: {
      protein: number;
      carbs: number;
      fats: number;
    };
    mealTiming: string[];
  };
  trainingPlan: {
    daysPerWeek: number;
    workouts: {
      dayNumber: number;
      exercises: {
        name: string;
        sets: number;
        reps: number;
        restPeriod: number;
      }[];
    }[];
  };
  durationWeeks: number;
  progressionProtocol: string;
};

interface ConversationalInterfaceProps {
  userId: string;
  user: User | null;
  initialProgram?: Program | null;
  initialExtractedData?: IntakeFormData | null;
  onProgramChange?: (program: Program | null) => void;
  preventNavigation?: boolean;
  tier?: string | null;
}

export const ConversationalInterface = forwardRef<ConversationalIntakeRef, ConversationalInterfaceProps>(({ userId, user, initialProgram, initialExtractedData, onProgramChange, preventNavigation, tier }, ref) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [extractedData, setExtractedData] = useState<IntakeFormData | null>(initialExtractedData || null);
  const [program, setProgram] = useState<Program | null>(null);
  const [isGeneratingProgram, setIsGeneratingProgram] = useState(false);
  const [isUpsellOpen, setIsUpsellOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const submissionInFlight = useRef(false);
  const welcomeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [currentProfileIndex, setCurrentProfileIndex] = useState(Math.floor(Math.random() * Object.keys(SAMPLE_PROFILES).length));
  const [showDataReview, setShowDataReview] = useState(false);
  const [localUserId, setLocalUserId] = useState(userId);
  const [localUser, setLocalUser] = useState(user);
  const isReturningUser = !!initialExtractedData;
  const [generationProgress, setGenerationProgress] = useState<GenerationProgress | undefined>(undefined);

  const router = useRouter();

  // Streaming generation hook with phase tracking
  const {
    generate: generateStreaming,
    isGenerating: isStreamGenerating,
    phases: streamedPhases,
    programMeta: streamedProgramMeta,
  } = useStreamingGeneration({
    onProgress: (progress) => {
      setGenerationProgress(progress);
    },
    onPhase: (phase, phaseNumber, totalPhases) => {
      console.log(`[UI] Phase ${phaseNumber} received, total: ${totalPhases}`);
    },
    onProgramMeta: (meta) => {
      console.log(`[UI] Program meta received: ${meta.name}`);
    },
    onComplete: (result) => {
      if (result.success && result.savedProgram) {
        setProgram(result.program);
        setIsGeneratingProgram(false);
        sendGTMEvent({ event: 'program created successfully', value: result.savedProgram });
        clearWelcomeData(); // Clear claim welcome banner when user creates their own program

        // Navigate to appropriate page
        const isAuthenticated = localUser?.email;
        if (isAuthenticated) {
          router.replace(`/dashboard/${result.savedProgram.id}`);
        } else {
          router.replace(`/program/review?userId=${localUserId}&programId=${result.savedProgram.id}`);
        }
      }
    },
    onError: (error) => {
      console.error('Generation error:', error);
      setIsGeneratingProgram(false);
      setGenerationProgress(undefined);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "I encountered an error while creating your program. Please try again."
      }]);
    },
  });

  useEffect(() => {
    if (initialProgram) {
      setProgram(initialProgram);
    }
  }, [initialProgram]);

  // Set custom welcome message for returning users (#107)
  useEffect(() => {
    if (isReturningUser && messages.length === 0) {
      setMessages([{
        role: 'assistant',
        content: `Good to see you again! Last time we set you up with ${(initialExtractedData as any)?.daysPerWeek || 'a few'} days a week focused on ${(initialExtractedData as any)?.goals || 'your fitness'}. Ready for something new, or want to keep building on that?`
      }]);
    }
  }, [isReturningUser, initialExtractedData, messages.length]);

  // Add escape key handler
  useEffect(() => {
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isUpsellOpen) {
        setIsUpsellOpen(false);
      }
    };

    document.addEventListener('keydown', handleEscapeKey);
    return () => {
      document.removeEventListener('keydown', handleEscapeKey);
    };
  }, [isUpsellOpen]);

  const scrollToBottom = () => {
    const messagesContainer = document.querySelector('.messages-container');
    if (messagesContainer) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  };

  useEffect(() => {
    // Initial welcome message with typing effect (skip for returning users - they get custom message)
    if (isReturningUser) return;

    setIsTyping(true);
    welcomeTimer.current = setTimeout(() => {
      welcomeTimer.current = null;
      setMessages([
        {
          role: "assistant",
          content: getRandomWelcomeMessage(),
        },
      ]);
      setIsTyping(false);
    }, 1000);
    return () => {
      if (welcomeTimer.current) clearTimeout(welcomeTimer.current);
    };
  }, [isReturningUser]);
  
  useEffect(() => {
    if (isGeneratingProgram) {
      setInputValue("");
      const textArea = document.querySelector('textarea');
      if (textArea) {
        // textArea.disabled = true;
      }
    }
  }, [isGeneratingProgram]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Handle program modification request
  // -- not ready for the big leagues just yet
  const handleProgramModification = async (userMessage: Message, program: Program) => {
    setIsGeneratingProgram(true);
    try {
      const result = await processModificationRequest(
        [...messages, userMessage],
        localUserId,
        program,
        inputValue
      );
      if (result?.success) {
        if (result.needsClarification) {
          // AI needs more information
          setTimeout(() => {
            setMessages(prev => [...prev, {
              role: "assistant",
              content: result.message
            }]);
            setIsTyping(false);
          }, Math.random() * 1000 + 500);
        } else {
          // AI has modified the program
          setTimeout(() => {
            setMessages(prev => [...prev, {
              role: "assistant",
              content: `I've made the requested changes: ${result.message}`
            }]);
            setProgram(result.program ? result.program.program as Program : null);
            setIsTyping(false);
          }, Math.random() * 1000 + 500);
        }
      } else {
        setMessages(prev => [...prev, {
          role: "assistant",
          content: result?.message || "Sorry, I couldn't process that request. Please try again."
        }]);
        setIsTyping(false);
      }
    } catch (error) {
      console.error('Error in handleProgramModification:', error);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Sorry, something went wrong while processing your request. Please try again."
      }]);
      setIsTyping(false);
    } finally {
      setIsGeneratingProgram(false);
    }
  };

  // Work on getting the right data from the user to generate a program
  const handleInitialIntake = async (userMessage: Message, activeUserId: string) => {
    try {
      // Pass existing extractedData so returning users don't get asked redundant questions (#107)
      const result = await processUserMessage([...messages, userMessage], activeUserId, extractedData as any);

      if (result.success) {
        if (result.extractedData) {
          setExtractedData(result.extractedData);
        }

        if (result.readyForProgram && result.extractedData) {
          setIsTyping(false);
          setMessages(prev => [...prev, {
            role: "assistant",
            content: "Great! I have enough information. Let's review everything before creating your program."
          }]);
          setShowDataReview(true);
          return;
        } else {
          setTimeout(() => {
            setMessages(prev => [...prev, { role: "assistant", content: result.message }]);
            setIsTyping(false);
          }, Math.random() * 1000 + 500);
        }
      } else {
        // Handle failure case from processUserMessage
        console.error('processUserMessage returned failure:', result);
        setIsTyping(false);
        setMessages(prev => [...prev, {
          role: "assistant",
          content: result?.message || "I had trouble processing that. Could you try rephrasing?"
        }]);
      }
    } catch (error) {
      // Handle network errors or unexpected exceptions
      console.error('Error in handleInitialIntake:', error);
      setIsTyping(false);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Something went wrong on my end. Please try again."
      }]);
    }
  };

  const handleDataReviewConfirm = async () => {
    if (!extractedData) {
      console.error('No extracted data available');
      return;
    }

    setShowDataReview(false);
    setIsGeneratingProgram(true);
    setGenerationProgress({ stage: 'idle', message: 'Starting...', progress: 0 });
    setMessages(prev => [...prev, {
      role: "assistant",
      content: "Great! I'll create your personalized program now. Let me put that together for you..."
    }]);

    // Track the actual userId to use (React state updates are async)
    let activeUserId = localUserId;

    // Create user if we don't have one
    if (!activeUserId) {
      const newUserId = uuidv4();
      const result = await createAnonUser(newUserId);
      if (result.success && result.user) {
        activeUserId = result.user.id;
        setLocalUserId(result.user.id);
        setLocalUser(result.user);
      } else {
        console.error('Failed to create anonymous user');
        setIsGeneratingProgram(false);
        setGenerationProgress(undefined);
        setMessages(prev => [...prev, {
          role: "assistant",
          content: "I encountered an error while creating your program. Please try again."
        }]);
        return;
      }
    }

    // If user came in via ?tier=jacked, start their trial.
    // Anon users won't have a session yet — defer to dashboard via localStorage.
    if (tier === 'jacked') {
      try {
        const trialRes = await fetch('/api/trial/start', { method: 'POST' });
        if (trialRes.ok) {
          toast.success('Your 14-day Jacked trial is active! All premium features unlocked.');
        } else {
          // 401 (not authed yet) or other error — dashboard picks it up after sign-in
          localStorage.setItem('pendingTrial', 'jacked');
        }
      } catch {
        // Network error — same fallback
        localStorage.setItem('pendingTrial', 'jacked');
      }
    }

    // Convert extractedData to intake format and use streaming generation
    const intakeData = convertToIntakeFormat(extractedData);
    generateStreaming({
      userId: activeUserId,
      intakeData,
      context: { generationType: 'new' as const },
    });
  };

  const handleRequestMoreDetails = (topics: string[]) => {
    setShowDataReview(false);
    
    const topicQuestions = {
      injuries: "Could you tell me about any past injuries or ongoing physical limitations that might affect your training?",
      fitness: "What types of workouts or sports have you done in the past, and what were your experiences with them?",
      preferences: "Are there specific exercises or types of movements you particularly enjoy or want to avoid?",
      nutrition: "Do you have any dietary restrictions or specific nutrition goals we should consider?",
      recovery: "How would you describe your typical sleep patterns and stress levels?",
      other: "Anything else that needs correction or clarification?"
    };
    
    const selectedQuestions = topics.map(topic => topicQuestions[topic as keyof typeof topicQuestions]).join("\n\n");
    
    setMessages(prev => [...prev, {
      role: "assistant",
      content: `I'd love to learn more to make your program even better. ${selectedQuestions}`
    }]);
    setIsTyping(false);
  };

  const handleSubmit = async (e: React.FormEvent, submittedValue = inputValue) => {
    e.preventDefault();
    const content = submittedValue.trim();
    if (!content || submissionInFlight.current || isGeneratingProgram || (isTyping && messages.length > 0)) return;

    // Guard synchronously; quick prompts can fire again before React rerenders.
    submissionInFlight.current = true;
    try {
      sendGTMEvent({ event: 'chat message sent', value: content });
      if (welcomeTimer.current) {
        clearTimeout(welcomeTimer.current);
        welcomeTimer.current = null;
      }
      const userMessage: Message = { role: "user", content };
      setMessages(prev => [...prev, userMessage]);
      setInputValue("");
      setIsTyping(true);

      // Both /hi and the embedded form need ownership proof before their first chat.
      let activeUserId = localUserId;
      if (!activeUserId) {
        const result = await createAnonUser(uuidv4());
        if (!result.success || !result.user) {
          throw new Error('Failed to create anonymous user');
        }
        activeUserId = result.user.id;
        setLocalUserId(result.user.id);
        setLocalUser(result.user);
      }

      if (program) {
        await handleProgramModification(userMessage, program);
        return;
      }
      await handleInitialIntake(userMessage, activeUserId);
    } catch (error) {
      console.error('Failed to submit message:', error);
      setIsTyping(false);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "I encountered an error. Please try again."
      }]);
    } finally {
      submissionInFlight.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && e.metaKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }

    // Check for test=true in URL params
    let isTest = false;
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      isTest = urlParams.get('test') === 'true';
    }

    if (isTest) {      
      if ((e.key === 'p' || e.key === 'P') && (e.shiftKey)) {
        e.preventDefault();
        const profiles = Object.values(SAMPLE_PROFILES);
        const profile = profiles[currentProfileIndex];
        
        const message = `Hi! ${profile.additionalInfo} I'm ${profile.age} years old, ${profile.sex}, ${profile.weight} lbs, ${profile.height} inches tall. My main goal is ${profile.trainingGoal.replace('_', ' ')}. I can train ${profile.daysAvailable} days per week and have about ${profile.dailyBudget} minutes per session. I prefer ${profile.trainingPreferences.join(', ')} for workouts.`;
        
        setInputValue(message);
        setCurrentProfileIndex(() => Math.floor(Math.random() * profiles.length));
        // incremental version
        // setCurrentProfileIndex((prev) => (prev + 1) % profiles.length);
      }

      if ((e.key === 'd' || e.key === 'D') && e.shiftKey) {
        e.preventDefault();
        loadDemoProgram();
      }
    }
  };

  const demoUser = async () => {
    if (!localUserId) {
      const newUserId = uuidv4();
      const result = await createAnonUser(newUserId);
      if (result.success && result.user) {
        return result.user;
      }
      throw new Error('Failed to create anonymous user');
    }

    const result = await getUser(localUserId);
    if (!result.success || !result.user) {
      const createResult = await createAnonUser(localUserId);
      if (!createResult.success || !createResult.user) {
        throw new Error('Failed to create/get user');
      }
      return createResult.user;
    }

    return result.user;
  };

  const loadDemoProgram = async () => {
    try {
      const user = await demoUser();
      
      // Save demo intake using server action
      const demoIntake = await saveDemoIntake(user.id);
      console.log("🚀 ~ loadDemoProgram ~ demoIntake:", demoIntake)

      // Add intake conversation to message history
      setMessages([
        {
          role: "assistant",
          content: getRandomWelcomeMessage()
        },
        {
          role: "user",
          content: `Hi! I'm 30, male, 180lbs, 6'0" tall. Looking to build muscle. Can train 5 days/week, 90 mins/session. Athletic background, looking to build muscle while maintaining conditioning.`
        },
        {
          role: "assistant",
          content: "Great! I have all the information I need. Let me create your program..."
        }
      ]);
      
      setIsGeneratingProgram(true);
      
      // Simulate a brief loading state
      setTimeout(() => {
        const transformedProgram = {
          id: `draft-${Date.now()}`,
          name: exampleProgram.programName,
          description: exampleProgram.programDescription,
          createdBy: localUserId,
          createdAt: new Date(),
          updatedAt: new Date(),
          user: {
            id: localUserId,
            email: user?.email || "",
            createdAt: new Date(),
            updatedAt: new Date(),
            password: null,
            isPremium: false,
          },
          workoutPlans: exampleProgram.phases.map(phase => ({
            id: `phase-${phase.phase}`,
            userId: localUserId,
            programId: `draft-${Date.now()}`,
            phase: phase.phase,
            bodyFatPercentage: phase.bodyComposition.bodyFatPercentage,
            muscleMassDistribution: phase.bodyComposition.muscleMassDistribution,
            dailyCalories: phase.nutrition.dailyCalories,
            proteinGrams: phase.nutrition.macros.protein,
            carbGrams: phase.nutrition.macros.carbs,
            fatGrams: phase.nutrition.macros.fats,
            mealTiming: phase.nutrition.mealTiming,
            progressionProtocol: phase.progressionProtocol,
            daysPerWeek: phase.trainingPlan.daysPerWeek,
            durationWeeks: phase.durationWeeks,
            createdAt: new Date(),
            updatedAt: new Date(),
            workouts: phase.trainingPlan.workouts.map(workout => ({
              id: `workout-${workout.day}`,
              workoutPlanId: `phase-${phase.phase}`,
              dayNumber: workout.day,
              createdAt: new Date(),
              updatedAt: new Date(),
              exercises: workout.exercises.map(exercise => ({
                id: `exercise-${exercise.name}-${workout.day}`,
                workoutId: `workout-${workout.day}`,
                name: exercise.name,
                sets: exercise.sets,
                reps: exercise.reps,
                restPeriod: exercise.restPeriod,
                createdAt: new Date(),
                updatedAt: new Date(),
              }))
            }))
          }))
        };

        // @ts-ignore
        setProgram(transformedProgram);
        setIsGeneratingProgram(false);
        
        // Add a message to show it's demo mode
        setMessages(prev => [...prev, {
          role: "assistant",
          content: "Demo program loaded! You can now test program modifications."
        }]);
      }, 1000);
    } catch (error) {
      console.error("Failed to load demo program:", error);
      setIsGeneratingProgram(false);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Sorry, I couldn't load the demo program. Please try again."
      }]);
    }
  };

  const hasConversationStarted = messages.length > 1;

  // Hero form: large, prominent input shown before conversation starts
  const renderHeroForm = () => {
    if (hasConversationStarted || showDataReview || isGeneratingProgram || isTyping) return null;
    return (
      <form
        onSubmit={handleSubmit}
        className="w-full"
      >
        <div className="relative">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tell me about your goals, schedule, and what equipment you have..."
            rows={3}
            autoFocus={true}
            className="w-full p-6 border-2 border-[#E2E8F0] rounded-2xl bg-white text-[#0F172A] placeholder-[#94A3B8] focus:ring-4 focus:ring-[#FF6B6B]/15 focus:border-[#FF6B6B] resize-none transition-all duration-300 text-lg shadow-sm"
            style={{ fontFamily: "'Outfit', sans-serif" }}
          />
          <div className="flex items-center justify-between mt-3">
            <div className="hidden lg:block text-xs text-[#94A3B8]" style={{ fontFamily: "'Space Mono', monospace" }}>
              ⌘ + Return to send
            </div>
            <button
              type="submit"
              disabled={!inputValue.trim() || isTyping}
              className="ml-auto px-8 py-3.5 bg-[#FF6B6B] hover:bg-[#EF5350] text-white text-base font-semibold rounded-xl shadow-lg shadow-[#FF6B6B]/25 hover:shadow-xl hover:shadow-[#FF6B6B]/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
            >
              Start chatting
            </button>
          </div>
        </div>
      </form>
    );
  };

  // Compact form shown at bottom of chat once conversation is underway
  const renderChatForm = () => {
    if (!hasConversationStarted || showDataReview || isGeneratingProgram) return null;
    return (
      <form
        onSubmit={handleSubmit}
        className="mt-4"
      >
        <div className="flex flex-col space-y-3">
          <div className="relative">
            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Keep the info coming!"
              rows={3}
              autoFocus={true}
              className="w-full p-5 border-2 border-[#F1F5F9] rounded-xl bg-[#F8FAFC] text-[#0F172A] placeholder-[#94A3B8] focus:ring-2 focus:ring-[#FF6B6B]/20 focus:border-[#FF6B6B] resize-none transition-all duration-300 text-base"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            />
            <div className="hidden lg:block absolute bottom-4 right-4 text-xs text-[#94A3B8]" style={{ fontFamily: "'Space Mono', monospace" }}>
              ⌘ + Return to send
            </div>
          </div>
          <button
            type="submit"
            disabled={!inputValue.trim() || isTyping}
            className="px-8 py-4 bg-[#FF6B6B] hover:bg-[#EF5350] text-white text-lg font-semibold rounded-xl shadow-lg shadow-[#FF6B6B]/25 hover:shadow-xl hover:shadow-[#FF6B6B]/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
          >
            Tell me more
          </button>
        </div>
      </form>
    );
  };

  useImperativeHandle(ref, () => ({
    prefillAndSubmit: (message: string) => {
      void handleSubmit({ preventDefault: () => {} } as React.FormEvent, message);
    }
  }));

  return (
    <>
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&family=Space+Mono:wght@400;700&display=swap');
      `}</style>

      <div
        className={`flex flex-col min-h-[calc(100vh-10rem)] ${program ? 'max-w-full' : 'max-w-5xl mx-auto px-6 py-10'}`}
        style={{ fontFamily: "'Outfit', sans-serif" }}
      >
        {program ? (
          <ProgramDisplay
            program={program}
            userEmail={localUser?.email}
            userId={localUserId}
            onRequestUpsell={() => setIsUpsellOpen(!isUpsellOpen)}
            isUpsellOpen={isUpsellOpen}
            onCloseUpsell={() => setIsUpsellOpen(false)}
          />
        ) : showDataReview && extractedData ? (
          <DataReviewTransition
            intakeData={extractedData}
            onConfirm={handleDataReviewConfirm}
            onRequestMore={handleRequestMoreDetails}
          />
        ) : isGeneratingProgram ? (
          <GeneratingProgramTransition
            progress={generationProgress}
            phases={streamedPhases}
            programMeta={streamedProgramMeta}
          />
        ) : (
          <div className="flex-1 flex flex-col">
            {/* ===== PRE-CONVERSATION: Hero + Input + Shortcuts ===== */}
            {!hasConversationStarted && !isTyping && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center"
              >
                {/* Hero Section */}
                <div className="text-center mb-8 mt-4">
                  <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-[#0F172A] mb-3">
                    Let&apos;s Build Your Program
                  </h1>
                  <p className="text-[#64748B] text-lg md:text-xl max-w-lg mx-auto">
                    Tell me about your goals, schedule, and what equipment you have access to.
                  </p>
                </div>

                {/* Welcome message bubble */}
                {messages.length === 1 && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="w-full max-w-2xl mx-auto mb-6"
                  >
                    <div className="bg-[#0F172A] text-white p-4 rounded-2xl rounded-tl-sm shadow-lg">
                      <p className="text-base leading-relaxed whitespace-pre-wrap">{messages[0].content}</p>
                    </div>
                  </motion.div>
                )}

                {/* Quick Start Prompts - chat shortcuts above input */}
                <div className="flex flex-wrap justify-center gap-2 mb-4 max-w-2xl mx-auto">
                  {QUICK_PROMPTS.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        void handleSubmit({ preventDefault: () => {} } as React.FormEvent, prompt.message);
                      }}
                      className="px-4 py-2 bg-[#F8FAFC] hover:bg-[#FFE5E5] border border-[#E2E8F0] hover:border-[#FF6B6B] rounded-full text-sm text-[#475569] hover:text-[#0F172A] transition-all duration-200"
                    >
                      {prompt.label}
                    </button>
                  ))}
                </div>

                {/* Primary Action: Chat Input */}
                <div className="w-full max-w-2xl mx-auto mb-8">
                  {renderHeroForm()}
                </div>

                {/* "or" divider */}
                <div className="flex items-center w-full max-w-md mx-auto mb-6">
                  <div className="flex-1 h-px bg-[#E2E8F0]" />
                  <span className="px-4 text-sm text-[#94A3B8]" style={{ fontFamily: "'Space Mono', monospace" }}>or</span>
                  <div className="flex-1 h-px bg-[#E2E8F0]" />
                </div>

                {/* DIY Options - minimal text links */}
                <div className="flex flex-wrap justify-center gap-4">
                  {DIY_CARDS.map((card, idx) => (
                    <Link
                      key={idx}
                      href={card.href}
                      className="text-sm text-[#94A3B8] hover:text-[#FF6B6B] transition-colors duration-200"
                      style={{ fontFamily: "'Space Mono', monospace" }}
                    >
                      {card.label} →
                    </Link>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Typing indicator for initial message */}
            {!hasConversationStarted && isTyping && (
              <div className="flex items-center justify-center space-x-2 py-12">
                <div className="w-2 h-2 bg-[#FF6B6B] rounded-full animate-bounce" />
                <div className="w-2 h-2 bg-[#FF6B6B] rounded-full animate-bounce" style={{ animationDelay: "0.15s" }} />
                <div className="w-2 h-2 bg-[#FF6B6B] rounded-full animate-bounce" style={{ animationDelay: "0.3s" }} />
              </div>
            )}

            {/* ===== POST-CONVERSATION: Chat Messages ===== */}
            {hasConversationStarted && (
              <>
                <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 messages-container relative bg-white rounded-2xl border border-[#F1F5F9] shadow-sm">
                  <AnimatePresence>
                    {messages.map((message, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className={`flex ${message.role === "assistant" ? "justify-start" : "justify-end"}`}
                      >
                        <div
                          className={`max-w-[85%] p-5 rounded-2xl transition-all duration-300 ${
                            message.role === "assistant"
                              ? "bg-[#0F172A] text-white shadow-lg"
                              : "bg-white border-l-4 border-[#FF6B6B] text-[#0F172A] shadow-sm"
                          }`}
                        >
                          <p className={`whitespace-pre-wrap text-base leading-relaxed ${message.role === "assistant" ? "text-white" : "text-[#0F172A]"}`}>
                            {message.content}
                          </p>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  {isTyping && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex items-center space-x-2"
                    >
                      <div className="w-2 h-2 bg-[#FF6B6B] rounded-full animate-bounce" />
                      <div className="w-2 h-2 bg-[#FF6B6B] rounded-full animate-bounce" style={{ animationDelay: "0.15s" }} />
                      <div className="w-2 h-2 bg-[#FF6B6B] rounded-full animate-bounce" style={{ animationDelay: "0.3s" }} />
                    </motion.div>
                  )}
                  <div ref={messagesEndRef} />

                  {/* Escape hatch link */}
                  {!isTyping && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.5 }}
                      className="absolute bottom-3 right-3"
                    >
                      <Link
                        href="/templates"
                        className="text-xs text-[#94A3B8] hover:text-[#64748B] transition-colors"
                        style={{ fontFamily: "'Space Mono', monospace" }}
                      >
                        Prefer to build your own? →
                      </Link>
                    </motion.div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {renderChatForm()}
      </div>
    </>
  );
});

ConversationalInterface.displayName = 'ConversationalInterface';
