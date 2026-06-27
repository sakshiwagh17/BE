import React, { useRef, useMemo, useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  LineChart,
  Line,
  Legend,
} from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const demoScores = {
  Openness: 3.8,
  Conscientiousness: 3.5,
  Extraversion: 4.0,
  Agreeableness: 3.9,
  Neuroticism: 2.1,
};

function ResultPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const reportRef = useRef();
  const [showComparison, setShowComparison] = useState(false);

  const type = location.state?.type || "General";
  const analysisType = location.state?.analysisType || "video";
  const processingTime = location.state?.processingTime || 0;
  const stateScores = location.state?.scores;
  const modelComparison = location.state?.modelComparison;

  const scores = useMemo(() => {
    return stateScores && Object.keys(stateScores).length > 0
      ? stateScores
      : demoScores;
  }, [stateScores]);

  const traits = useMemo(() => {
    const traitNames = [
      "Openness",
      "Conscientiousness",
      "Extraversion",
      "Agreeableness",
      "Neuroticism",
    ];

    const colors = ["#9fe320", "#00BFA6", "#FF9800", "#4CAF50", "#F44336"];

    return traitNames.map((name, idx) => ({
      name,
      value: Math.round(((scores[name] ?? 2.5) / 5) * 100),
      rawScore: Number(scores[name] ?? 2.5).toFixed(2),
      color: colors[idx],
    }));
  }, [scores]);

  const oceanInsights = {
    Openness: {
      label: "O - Openness",
      description: "Imagination & Curiosity",
      highDescription: "Creative, curious, and open to new experiences.",
      moderateDescription: "Balanced between creativity and practicality.",
      lowDescription: "Practical and prefers routine.",
      characteristics: {
        high: ["Creative", "Curious", "Adventurous"],
        moderate: ["Balanced", "Pragmatic"],
        low: ["Practical", "Consistent"],
      },
    },
    Conscientiousness: {
      label: "C - Conscientiousness",
      description: "Discipline & Organization",
      highDescription: "Highly organized and goal-oriented.",
      moderateDescription: "Balanced and adaptable.",
      lowDescription: "Spontaneous and flexible.",
      characteristics: {
        high: ["Organized", "Reliable"],
        moderate: ["Balanced"],
        low: ["Flexible", "Relaxed"],
      },
    },
    Extraversion: {
      label: "E - Extraversion",
      description: "Social Energy",
      highDescription: "Outgoing and energetic.",
      moderateDescription: "Balanced social energy.",
      lowDescription: "Reserved and introverted.",
      characteristics: {
        high: ["Outgoing", "Energetic"],
        moderate: ["Balanced"],
        low: ["Calm", "Focused"],
      },
    },
    Agreeableness: {
      label: "A - Agreeableness",
      description: "Compassion",
      highDescription: "Kind and cooperative.",
      moderateDescription: "Fair and diplomatic.",
      lowDescription: "Competitive and independent.",
      characteristics: {
        high: ["Kind", "Empathetic"],
        moderate: ["Balanced"],
        low: ["Direct", "Assertive"],
      },
    },
    Neuroticism: {
      label: "N - Neuroticism",
      description: "Emotional Stability",
      highDescription: "Emotionally sensitive.",
      moderateDescription: "Moderate emotional balance.",
      lowDescription: "Calm and resilient.",
      characteristics: {
        high: ["Sensitive"],
        moderate: ["Stable"],
        low: ["Calm", "Confident"],
      },
    },
  };

  const getLevel = (value) => {
    if (value >= 70) return "high";
    if (value >= 50) return "moderate";
    return "low";
  };

  const getTraitInsight = (trait) => {
    const level = getLevel(trait.value);
    const insight = oceanInsights[trait.name];

    return {
      description: insight[`${level}Description`],
      characteristics: insight.characteristics[level],
    };
  };

  const highestTrait = traits.reduce((max, t) =>
    t.value > max.value ? t : max
  );

  const handleDownloadPDF = async () => {
    const canvas = await html2canvas(reportRef.current, {
      scale: 2,
      backgroundColor: "#fff",
    });

    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("landscape", "mm", "a4");

    const imgWidth = 297;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    pdf.addImage(imgData, "PNG", 0, 0, imgWidth, imgHeight);
    pdf.save(`Personality_Report_${analysisType}.pdf`);
  };

  const generateSummary = () => {
    const topTraits = [...traits]
      .sort((a, b) => b.value - a.value)
      .slice(0, 2);

    const analysisSource =
      analysisType === "facial"
        ? "facial expression analysis"
        : analysisType === "audio"
          ? "voice and speech pattern analysis"
          : "combined facial expression and vocal analysis";

    return `Based on ${analysisSource}, your personality profile suggests strong ${topTraits[0].name.toLowerCase()} and ${topTraits[1].name.toLowerCase()}. You demonstrate qualities associated with ${getTraitInsight(topTraits[0]).description.toLowerCase()} and ${getTraitInsight(topTraits[1]).description.toLowerCase()}. This combination indicates a balanced personality with strengths that can contribute positively in collaborative, academic, and professional environments.`;
  };

  // Prepare comparison data for charts
  const comparisonChartData = useMemo(() => {
    if (!modelComparison) return null;

    const traitNames = ["Openness", "Conscientiousness", "Extraversion", "Agreeableness", "Neuroticism"];

    return traitNames.map(trait => ({
      name: trait,
      "Facial Model": modelComparison.facial_model?.[trait] ? Math.round((modelComparison.facial_model[trait] / 5) * 100) : null,
      "Audio Model": modelComparison.audio_model?.[trait] ? Math.round((modelComparison.audio_model[trait] / 5) * 100) : null,
      "Video Model": modelComparison.video_model?.[trait] ? Math.round((modelComparison.video_model[trait] / 5) * 100) : null,
    }));
  }, [modelComparison]);

  return (
    <div
      ref={reportRef}
      className="min-h-screen text-slate-200 px-4 py-10 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 pt-20"
    >
      {/* HEADER */}
      <div className="flex justify-between items-center mb-10 max-w-6xl mx-auto flex-wrap gap-4">
        <div>
          <h3 className="text-xl font-bold">Personality Analysis Report</h3>
          <p className="text-gray-400 text-sm">
            {type} • {processingTime.toFixed(2)}s
            <span className="ml-2 px-2 py-1 bg-gray-700 rounded">
              {analysisType.toUpperCase()}
            </span>
          </p>
        </div>

        <div className="flex gap-2">
          {modelComparison && (
            <button
              onClick={() => setShowComparison(!showComparison)}
              className="border border-purple-500 text-purple-400 px-4 py-2 rounded-lg hover:bg-purple-600 hover:text-white transition"
            >
              🔬 {showComparison ? "Hide" : "Show"} Model Comparison
            </button>
          )}
          
        </div>
      </div>

      {/* MODEL COMPARISON SECTION */}
      {showComparison && modelComparison && (
        <div className="mb-12 max-w-6xl mx-auto">
          <div className="bg-gradient-to-r from-purple-900/30 to-blue-900/30 border border-purple-500/30 rounded-3xl p-8">
            <h2 className="text-2xl font-bold mb-6 text-center">🔬 Multi-Model Comparison</h2>

            {/* Model Scores Grid */}
            <div className="grid md:grid-cols-3 gap-6 mb-8">
              {modelComparison.facial_model && (
                <div className="bg-slate-800/50 border border-green-500/30 rounded-2xl p-6">
                  <div className="text-center mb-4">
                    <h3 className="text-lg font-bold text-green-400">😊 Facial Model</h3>
                    <p className="text-xs text-gray-400 mt-1">Analyzes facial expressions</p>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(modelComparison.facial_model).map(([trait, value]) => (
                      <div key={trait} className="flex justify-between text-sm">
                        <span className="text-gray-400">{trait}</span>
                        <span className="font-bold text-green-400">{value?.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {modelComparison.audio_model && (
                <div className="bg-slate-800/50 border border-blue-500/30 rounded-2xl p-6">
                  <div className="text-center mb-4">
                    <h3 className="text-lg font-bold text-blue-400">🔊 Audio Model</h3>
                    <p className="text-xs text-gray-400 mt-1">Analyzes voice patterns</p>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(modelComparison.audio_model).map(([trait, value]) => (
                      <div key={trait} className="flex justify-between text-sm">
                        <span className="text-gray-400">{trait}</span>
                        <span className="font-bold text-blue-400">{value?.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {modelComparison.video_model && (
                <div className="bg-slate-800/50 border border-orange-500/30 rounded-2xl p-6">
                  <div className="text-center mb-4">
                    <h3 className="text-lg font-bold text-orange-400">🎬 Video Model</h3>
                    <p className="text-xs text-gray-400 mt-1">Combined analysis</p>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(modelComparison.video_model).map(([trait, value]) => (
                      <div key={trait} className="flex justify-between text-sm">
                        <span className="text-gray-400">{trait}</span>
                        <span className="font-bold text-orange-400">{value?.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Comparison Chart */}
            {comparisonChartData && (
              <div className="bg-slate-900/50 rounded-2xl p-6">
                <h3 className="text-lg font-bold mb-4">Trait Score Comparison (%)</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={comparisonChartData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" tick={{ fill: "#cbd5e1", fontSize: 11 }} />
                    <YAxis tick={{ fill: "#94a3b8" }} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px" }}
                      cursor={{ fill: "rgba(255,255,255,0.05)" }}
                    />
                    <Legend />
                    {modelComparison.facial_model && <Bar dataKey="Facial Model" fill="#10b981" />}
                    {modelComparison.audio_model && <Bar dataKey="Audio Model" fill="#3b82f6" />}
                    {modelComparison.video_model && <Bar dataKey="Video Model" fill="#f97316" />}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Recommended Model */}
            <div className="mt-6 p-4 bg-slate-800/50 border-l-4 border-yellow-500 rounded">
              <p className="text-sm">
                <span className="font-bold text-yellow-400">💡 Recommended:</span>
                <span className="text-gray-300 ml-2">
                  {modelComparison.recommended_model === "facial_model"
                    ? "Facial Model (best for facial analysis)"
                    : modelComparison.recommended_model === "audio_model"
                      ? "Audio Model (best for voice analysis)"
                      : "Video Model (combined facial + audio analysis)"}
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* DOMINANT TRAIT */}
      <div className="flex justify-center mb-12">
        <div
          className="w-full max-w-2xl rounded-3xl p-10 backdrop-blur-xl border shadow-2xl text-center"
          style={{
            background: `linear-gradient(135deg, ${highestTrait.color}25, rgba(15,23,42,0.9))`,
            borderColor: highestTrait.color,
          }}
        >
          <p className="uppercase tracking-widest text-gray-400 mb-2">
            Dominant Trait
          </p>

          <h2
            className="text-3xl font-bold mb-4"
            style={{ color: highestTrait.color }}
          >
            {oceanInsights[highestTrait.name].label}
          </h2>

          <div
            className="text-7xl font-extrabold mb-4"
            style={{ color: highestTrait.color }}
          >
            {highestTrait.value}%
          </div>

          <p className="text-lg text-slate-300">
            {getTraitInsight(highestTrait).description}
          </p>
        </div>
      </div>



      {/* CHARTS */}
      <div className="grid md:grid-cols-2 gap-12 max-w-6xl mx-auto mb-12">
        {/* Bar Chart */}
        <div className="bg-slate-900/70 backdrop-blur-xl border border-slate-700 rounded-3xl p-6 shadow-xl">
          <h2 className="text-xl font-bold text-white mb-4">
            OCEAN Distribution
          </h2>

          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={traits} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" tick={{ fill: "#cbd5e1", fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <Tooltip
                formatter={(value) => [`${value}%`, "Score"]}
                cursor={{ fill: "rgba(255,255,255,0.05)" }}
                contentStyle={{
                  background: "#94a3b8",
                  border: "1px solid #334155",
                  borderRadius: "12px",
                  color: "#fff"
                }}
              />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} barSize={24}>
                {traits.map((trait) => (
                  <Cell key={trait.name} fill={trait.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Radar Chart */}
        <div className="bg-slate-900/70 backdrop-blur-xl border border-slate-700 rounded-3xl p-6 shadow-xl">
          <h2 className="text-xl font-bold text-white mb-4">
            Personality Profile
          </h2>

          <ResponsiveContainer width="100%" height={280}>
            <RadarChart data={traits}>
              <PolarGrid stroke="#334155" />
              <PolarAngleAxis dataKey="name" tick={{ fill: "#cbd5e1", fontSize: 11 }} />
              <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fill: "#94a3b8" }} />
              <Radar
                name="Score"
                dataKey="value"
                stroke="#00BFA6"
                fill="#00BFA6"
                fillOpacity={0.35}
                strokeWidth={3}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* SUMMARY */}
      <div className="max-w-6xl mx-auto mb-10">
        <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="text-3xl">🧠</div>
            <h2 className="text-2xl font-bold">AI Personality Summary</h2>
          </div>

          <p className="text-slate-300 leading-8 text-lg">
            {generateSummary()}
          </p>
        </div>
      </div>

      {/* TRAIT INSIGHTS */}
      <div className="max-w-6xl mx-auto mb-10">
        <h2 className="text-2xl font-bold mb-6">Trait Insights</h2>

        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {traits.map((trait) => {
            const insight = getTraitInsight(trait);

            return (
              <div
                key={trait.name}
                className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl hover:scale-105 transition-all duration-300"
              >
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-xl font-bold" style={{ color: trait.color }}>
                    {trait.name}
                  </h3>

                  <span className="text-lg font-bold" style={{ color: trait.color }}>
                    {trait.value}%
                  </span>
                </div>

                <p className="text-slate-300 mb-4">{insight.description}</p>

                <div className="flex flex-wrap gap-2">
                  {insight.characteristics.map((item) => (
                    <span
                      key={item}
                      className="px-3 py-1 rounded-full text-sm bg-slate-700 text-slate-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ACTIONS */}
      <div className="flex gap-4 justify-center max-w-6xl mx-auto">
        <button
          onClick={() => navigate("/select")}
          className="border px-5 py-2 rounded-lg hover:bg-white hover:text-black transition"
        >
          ← New Analysis
        </button>

        <button
          onClick={() => navigate("/")}
          className="border px-5 py-2 rounded-lg hover:bg-white hover:text-black transition"
        >
          🏠 Home
        </button>
      </div>
    </div>
  );
}

export default ResultPage;
