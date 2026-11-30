/**
 * ============================================================================
 * sarojparajuli.com.np — Interactive Statistical Analytics Engine (Chart.js)
 * Parses assets/iphone_sales_dataset.csv & renders theme-aware telemetry
 * ============================================================================
 */
(function() {
  let salesChartInstance = null;
  let parsedDataset = [];
  let aggregatedModels = [];

  window.SarojAnalytics = {
    init: async function() {
      const canvas = document.getElementById("salesDatasetChart") || document.getElementById("analyticsChartCanvas");
      if (!canvas || !window.Chart) return;

      try {
        if (!parsedDataset.length) {
          const response = await fetch("/assets/iphone_sales_dataset.csv");
          if (!response.ok) throw new Error("Could not load CSV dataset");
          const csvText = await response.text();
          this.parseCSV(csvText);
        }
        this.renderSummaryMetrics();
        this.renderChart();
      } catch (err) {
        console.warn("Analytics dataset load notice:", err.message);
        this.renderFallbackChart();
      }
    },

    /**
     * Re-render chart when user switches Dark / Light theme
     */
    refreshTheme: function() {
      if (salesChartInstance && aggregatedModels.length) {
        this.renderChart();
      }
    },

    /**
     * Parse raw CSV into structured transaction objects & model aggregates
     * Columns: Order_ID,Customer_Name,Country,iPhone_Model,Storage,Color,Quantity,Price,Sale_Date,Payment_Method
     */
    parseCSV: function(csvText) {
      const lines = csvText.trim().split(/\r?\n/);
      if (lines.length < 2) return;

      parsedDataset = [];
      const modelMap = new Map();

      for (let i = 1; i < lines.length; i++) {
        const row = lines[i].split(",").map(cell => cell.replace(/^"|"$/g, "").trim());
        if (row.length < 8) continue;

        const orderId = row[0];
        const country = row[2];
        const model = row[3];
        const storage = row[4];
        const color = row[5];
        const quantity = parseInt(row[6], 10) || 0;
        const unitPrice = parseFloat(row[7]) || 0;
        const saleDate = row[8] || "";
        const paymentMethod = row[9] || "";
        const lineRevenue = quantity * unitPrice;

        if (!model) continue;

        parsedDataset.push({
          orderId,
          country,
          model,
          storage,
          color,
          quantity,
          unitPrice,
          lineRevenue,
          saleDate,
          paymentMethod
        });

        if (!modelMap.has(model)) {
          modelMap.set(model, { model, orders: 0, units: 0, revenue: 0 });
        }
        const entry = modelMap.get(model);
        entry.orders += 1;
        entry.units += quantity;
        entry.revenue += lineRevenue;
      }

      aggregatedModels = Array.from(modelMap.values()).sort((a, b) => b.revenue - a.revenue);
    },

    /**
     * Render statistical summary metrics into the dashboard
     */
    renderSummaryMetrics: function() {
      if (!parsedDataset.length) return;

      const totalOrders = parsedDataset.length;
      const totalUnits = parsedDataset.reduce((sum, d) => sum + d.quantity, 0);
      const totalRevenue = parsedDataset.reduce((sum, d) => sum + d.lineRevenue, 0);
      const avgUnitPrice = totalUnits > 0 ? Math.round(totalRevenue / totalUnits) : 0;

      const elRecords = document.getElementById("csvMetricRecords");
      const elUnits = document.getElementById("csvMetricAvgRating");
      const elRevenue = document.getElementById("csvMetricTopReviews");
      const elAvgPrice = document.getElementById("csvMetricMaxDiscount");

      if (elRecords) elRecords.textContent = totalOrders.toLocaleString() + " Orders";
      if (elUnits) elUnits.textContent = totalUnits.toLocaleString() + " Units";
      if (elRevenue) elRevenue.textContent = "$" + totalRevenue.toLocaleString();
      if (elAvgPrice) elAvgPrice.textContent = "$" + avgUnitPrice.toLocaleString();
    },

    /**
     * Render theme-aware dual-axis Chart.js visualization
     */
    renderChart: function() {
      const canvas = document.getElementById("salesDatasetChart") || document.getElementById("analyticsChartCanvas");
      if (!canvas || !window.Chart) return;

      if (salesChartInstance) {
        salesChartInstance.destroy();
      }

      const isLight = document.documentElement.getAttribute("data-theme") === "light";
      const tickColor = isLight ? "#475569" : "#94a3b8";
      const gridColor = isLight ? "rgba(15, 23, 42, 0.08)" : "rgba(148, 163, 184, 0.08)";
      const legendColor = isLight ? "#334155" : "#cbd5e1";
      const tooltipBg = isLight ? "#0f172a" : "#0d1527";

      const labels = aggregatedModels.map(m => m.model);
      const ctx = canvas.getContext("2d");

      salesChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
          labels: labels,
          datasets: [
            {
              label: "Gross Revenue ($)",
              data: aggregatedModels.map(m => m.revenue),
              backgroundColor: isLight ? "rgba(2, 132, 199, 0.78)" : "rgba(56, 189, 248, 0.65)",
              borderColor: isLight ? "#0284c7" : "#38bdf8",
              borderWidth: 1.5,
              borderRadius: 8,
              yAxisID: "y"
            },
            {
              label: "Units Sold",
              data: aggregatedModels.map(m => m.units),
              type: "line",
              borderColor: isLight ? "#2563eb" : "#60a5fa",
              backgroundColor: "rgba(37, 99, 235, 0.16)",
              borderWidth: 2.5,
              tension: 0.32,
              pointBackgroundColor: isLight ? "#0284c7" : "#38bdf8",
              pointBorderColor: "#ffffff",
              pointBorderWidth: 1.5,
              pointRadius: 5,
              pointHoverRadius: 7,
              yAxisID: "y1"
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: "index",
            intersect: false
          },
          animation: {
            duration: 650,
            easing: "easeOutQuart"
          },
          plugins: {
            legend: {
              labels: {
                color: legendColor,
                font: { family: "Inter", size: 11, weight: "600" },
                usePointStyle: true,
                padding: 16
              }
            },
            tooltip: {
              backgroundColor: tooltipBg,
              titleColor: "#f8fafc",
              bodyColor: "#e2e8f0",
              borderColor: "rgba(56, 189, 248, 0.35)",
              borderWidth: 1,
              padding: 10,
              cornerRadius: 10,
              callbacks: {
                label: function(context) {
                  if (context.dataset.label.includes("Revenue")) {
                    return " Gross Revenue: $" + Number(context.raw).toLocaleString();
                  }
                  return " Units Sold: " + Number(context.raw).toLocaleString() + " units";
                }
              }
            }
          },
          scales: {
            x: {
              ticks: { color: tickColor, font: { family: "Inter", size: 11 } },
              grid: { display: false }
            },
            y: {
              type: "linear",
              position: "left",
              ticks: {
                color: tickColor,
                font: { family: "JetBrains Mono", size: 10 },
                callback: function(value) {
                  return "$" + (value / 1000).toFixed(0) + "k";
                }
              },
              grid: { color: gridColor }
            },
            y1: {
              type: "linear",
              position: "right",
              beginAtZero: true,
              ticks: {
                color: tickColor,
                font: { family: "JetBrains Mono", size: 10 }
              },
              grid: { drawOnChartArea: false }
            }
          }
        }
      });
    },

    renderFallbackChart: function() {
      const canvas = document.getElementById("salesDatasetChart") || document.getElementById("analyticsChartCanvas");
      if (!canvas || !window.Chart) return;
      const ctx = canvas.getContext("2d");
      if (salesChartInstance) salesChartInstance.destroy();
      salesChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
          labels: ["iPhone 14 Pro", "iPhone 15 Pro Max", "iPhone 13", "iPhone 15", "iPhone 12", "iPhone 14"],
          datasets: [{
            label: "Gross Revenue ($)",
            data: [105490, 101076, 90268, 79943, 63491, 54185],
            backgroundColor: "rgba(14, 165, 233, 0.7)",
            borderRadius: 8
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }
  };
})();
