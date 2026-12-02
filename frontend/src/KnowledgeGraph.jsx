
import React, { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

export default function KnowledgeGraph({
  concepts = { nodes: [], edges: [] },
}) {
  const svgRef = useRef(null);
  const [selected, setSelected] = useState(null);

  const nodes = concepts.nodes || [];
  const edges = concepts.edges || [];

  // Arrange nodes in columns according to their learning level.
  const levelX = {
    1: 100,
    2: 270,
    3: 440,
    4: 610,
  };

  const positions = nodes.map((node) => {
    const level = Number(node.level) || 1;

    const sameLevelNodes = nodes.filter(
      (item) => Number(item.level) === level
    );

    const index = sameLevelNodes.findIndex(
      (item) => item.id === node.id
    );

    const count = sameLevelNodes.length;

    const y =
      count === 1
        ? 260
        : 65 + (index * 390) / (count - 1);

    return {
      ...node,
      x: levelX[level] || 100,
      y,
    };
  });

  const getId = (node) =>
    typeof node === "object" ? node.id : node;

  const selectedNode = positions.find(
    (node) => node.id === selected
  );

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".kg-edge",
        {
          opacity: 0,
          strokeDashoffset: 500,
        },
        {
          opacity: 0.65,
          strokeDashoffset: 0,
          duration: 1.2,
          stagger: 0.06,
          ease: "power2.out",
        }
      );

      gsap.fromTo(
        ".kg-node",
        {
          opacity: 0,
          scale: 0.2,
        },
        {
          opacity: 1,
          scale: 1,
          duration: 0.65,
          stagger: 0.07,
          ease: "back.out(1.7)",
          delay: 0.2,
        }
      );
    }, svgRef);

    return () => ctx.revert();
  }, [concepts]);

  return (
    <div className="knowledge-graph">
      <div className="kg-heading">
        <div>
          <h3>Knowledge Graph</h3>
          <p>
            Explore how programming concepts connect
          </p>
        </div>

        <span>
          {nodes.length} concepts · {edges.length} connections
        </span>
      </div>

      <div className="kg-layout">
        <div className="kg-canvas">
          <svg
            ref={svgRef}
            viewBox="0 0 700 520"
            role="img"
            aria-label="Hierarchical programming concept graph"
          >
            {/* Level headings */}
            {[1, 2, 3, 4].map((level) => (
              <text
                key={level}
                x={levelX[level]}
                y="25"
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="12"
                fontWeight="600"
              >
                Level {level}
              </text>
            ))}

            {/* Connections */}
            {edges.map((edge, index) => {
              const source = positions.find(
                (node) => node.id === getId(edge.from)
              );

              const target = positions.find(
                (node) => node.id === getId(edge.to)
              );

              if (!source || !target) return null;

              return (
                <line
                  key={`${edge.from}-${edge.to}-${index}`}
                  className="kg-edge"
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={
                    edge.relation === "prerequisite"
                      ? "#a78bfa"
                      : "#64748b"
                  }
                  strokeWidth="1.7"
                  strokeDasharray="500"
                  strokeDashoffset="500"
                  opacity="0"
                />
              );
            })}

            {/* Concept nodes */}
            {positions.map((node) => {
              const isSelected = selected === node.id;

              return (
                <g
                  key={node.id}
                  className="kg-node"
                  role="button"
                  tabIndex={0}
                  aria-label={`Explore ${
                    node.label || node.name || node.id
                  }`}
                  onClick={() => setSelected(node.id)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" ||
                      event.key === " "
                    ) {
                      event.preventDefault();
                      setSelected(node.id);
                    }
                  }}
                  style={{
                    cursor: "pointer",
                    transformBox: "fill-box",
                    transformOrigin: "center",
                  }}
                >
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isSelected ? 29 : 25}
                    fill={isSelected ? "#8b5cf6" : "#20283b"}
                    stroke={
                      isSelected ? "#c4b5fd" : "#64748b"
                    }
                    strokeWidth={isSelected ? 3 : 1.7}
                  />

                  <text
                    x={node.x}
                    y={node.y + 36}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="16"
                  >
                    {node.label || node.name || node.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected concept details */}
        <aside className="kg-details">
          {selectedNode ? (
            <>
              <h3>
                {selectedNode.label ||
                  selectedNode.name ||
                  selectedNode.id}
              </h3>

              <p>
                {selectedNode.description ||
                  "Explore this concept and its connections in your learning graph."}
              </p>

              <p>
                Learning Level: {selectedNode.level || "N/A"}
              </p>

              <button onClick={() => setSelected(null)}>
                Clear selection
              </button>
            </>
          ) : (
            <>
              <h3>Explore a concept</h3>
              <p>
                Select any node to inspect its details.
              </p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
