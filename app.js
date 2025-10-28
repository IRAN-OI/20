class MarketOIAnalysis {
    constructor() {
        this.data = {};
        this.dates = ['14040726', '14040727', '14040728', '14040729', '14040730'];
        this.chart = null;
        this.maxDisplayDays = 21;
        this.marketOI = {};
    }

    async init() {
        try {
            await this.loadAllData();
            this.calculateMarketOI();
            this.renderChart();
            this.updateStats();
        } catch (error) {
            console.error('خطا در اجرای برنامه:', error);
        }
    }

    async loadAllData() {
        for (const date of this.dates) {
            try {
                const response = await fetch(`processed_data_${date}.json`);
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const jsonData = await response.json();
                this.data[date] = jsonData;
                console.log(`✅ ${date}: ${jsonData.length} نماد بارگذاری شد`);
            } catch (error) {
                console.error(`❌ خطا در بارگذاری ${date}:`, error);
            }
        }
    }

    getDisplayDates() {
        if (this.dates.length > this.maxDisplayDays) {
            return this.dates.slice(-this.maxDisplayDays);
        }
        return this.dates;
    }

    calculateMarketOI() {
        this.marketOI = {};

        for (const date of this.dates) {
            if (!this.data[date]) continue;

            let totalBuyOI = 0;
            let totalSellOI = 0;
            let totalWeight = 0;
            let validSymbols = 0;

            const filteredData = this.data[date].filter(item => {
                return item.volume_7days >= (0.6 * item.monthly_volume);
            });

            filteredData.forEach(item => {
                const weight = item.volume_7days;

                let buyOI = 0;
                if (item.buy_ratio < 1) {
                    buyOI = (1 - item.buy_ratio) * weight;
                } else {
                    buyOI = -(item.buy_ratio - 1) * weight;
                }

                let sellOI = 0;
                if (item.sell_ratio > 1) {
                    sellOI = (item.sell_ratio - 1) * weight;
                } else {
                    sellOI = -(1 - item.sell_ratio) * weight;
                }

                totalBuyOI += buyOI;
                totalSellOI += sellOI;
                totalWeight += weight;
                validSymbols++;
            });

            if (totalWeight > 0) {
                this.marketOI[date] = {
                    buyOI: totalBuyOI / totalWeight,
                    sellOI: totalSellOI / totalWeight,
                    netOI: (totalBuyOI - totalSellOI) / totalWeight,
                    symbolCount: validSymbols,
                    totalSymbols: this.data[date].length,
                    filteredSymbols: filteredData.length,
                    totalVolume: totalWeight
                };
            }
        }
    }

    renderChart() {
        const canvas = document.getElementById('oiChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const displayDates = this.getDisplayDates();

        const labels = displayDates.map(d => this.formatDate(d));
        const buyData = displayDates.map(d => this.marketOI[d]?.buyOI || 0);
        const sellData = displayDates.map(d => this.marketOI[d]?.sellOI || 0);
        const netData = displayDates.map(d => this.marketOI[d]?.netOI || 0);

        const buyColors = buyData.map(value => 
            value < 0 ? 'rgba(34, 197, 94, 0.7)' : 'rgba(239, 68, 68, 0.7)'
        );

        const sellColors = sellData.map(value => 
            value > 0 ? 'rgba(34, 197, 94, 0.7)' : 'rgba(239, 68, 68, 0.7)'
        );

        const netLineColors = netData.map(value => 
            value < 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
        );

        const maPeriod = Math.max(2, Math.floor(displayDates.length / 2));
        const trendData = this.calculateMovingAverage(netData, maPeriod);

        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'OI خرید',
                        data: buyData,
                        backgroundColor: buyColors,
                        borderColor: buyColors.map(c => c.replace('0.7', '1')),
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40
                    },
                    {
                        label: 'OI فروش',
                        data: sellData,
                        backgroundColor: sellColors,
                        borderColor: sellColors.map(c => c.replace('0.7', '1')),
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40
                    },
                    {
                        label: 'خالص OI',
                        data: netData,
                        type: 'line',
                        borderColor: 'rgba(251, 191, 36, 1)',
                        backgroundColor: 'rgba(251, 191, 36, 0.1)',
                        borderWidth: 3,
                        pointRadius: 4,
                        pointBackgroundColor: netLineColors,
                        pointBorderColor: netLineColors,
                        tension: 0.2,
                        segment: {
                            borderColor: ctx => {
                                if (ctx.type === 'segment') {
                                    const value = ctx.p1.parsed.y;
                                    return value < 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)';
                                }
                            }
                        }
                    },
                    {
                        label: `خط روند (MA ${maPeriod})`,
                        data: trendData,
                        type: 'line',
                        borderColor: 'rgba(156, 163, 175, 0.8)',
                        borderWidth: 2,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        tension: 0.3,
                        fill: false
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            font: { size: 14 },
                            padding: 15,
                            usePointStyle: true
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0,0,0,0.8)',
                        padding: 12,
                        displayColors: true,
                        callbacks: {
                            afterLabel: function(context) {
                                const date = displayDates[context.dataIndex];
                                const data = this.marketOI[date];
                                if (data) {
                                    return `تعداد نماد فیلتر شده: ${data.filteredSymbols} از ${data.totalSymbols}`;
                                }
                            }.bind(this)
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: displayDates.length > 15 ? 10 : 12 },
                            color: '#6B7280',
                            maxRotation: 45,
                            minRotation: displayDates.length > 10 ? 45 : 0
                        }
                    },
                    y: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: 12 },
                            color: '#6B7280',
                            callback: function(value) {
                                return value.toFixed(2);
                            }
                        },
                        title: {
                            display: true,
                            text: 'Open Interest (میانگین وزنی)',
                            font: { size: 14 }
                        }
                    }
                }
            }
        });
    }

    calculateMovingAverage(data, period) {
        const result = [];
        for (let i = 0; i < data.length; i++) {
            if (i < period - 1) {
                result.push(null);
            } else {
                let sum = 0;
                for (let j = 0; j < period; j++) {
                    sum += data[i - j];
                }
                result.push(sum / period);
            }
        }
        return result;
    }

    updateStats() {
        const displayDates = this.getDisplayDates();
        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];

        if (lastOI && firstOI) {
            // آمار OI خرید
            document.getElementById('buyOI').textContent = lastOI.buyOI.toFixed(3);
            const buyChange = ((lastOI.buyOI - firstOI.buyOI) / Math.abs(firstOI.buyOI || 1) * 100);
            document.getElementById('buyChange').textContent =
                `${buyChange > 0 ? '📈' : '📉'} ${Math.abs(buyChange).toFixed(1)}%`;
            document.getElementById('buyChange').className =
                `stat-change ${buyChange > 0 ? 'positive' : 'negative'}`;

            // آمار OI فروش
            document.getElementById('sellOI').textContent = lastOI.sellOI.toFixed(3);
            const sellChange = ((lastOI.sellOI - firstOI.sellOI) / Math.abs(firstOI.sellOI || 1) * 100);
            document.getElementById('sellChange').textContent =
                `${sellChange > 0 ? '📈' : '📉'} ${Math.abs(sellChange).toFixed(1)}%`;
            document.getElementById('sellChange').className =
                `stat-change ${sellChange < 0 ? 'positive' : 'negative'}`;

            // آمار خالص
            document.getElementById('netOI').textContent = lastOI.netOI.toFixed(3);
            const netChange = ((lastOI.netOI - firstOI.netOI) / Math.abs(firstOI.netOI || 1) * 100);
            document.getElementById('netChange').textContent =
                `${netChange > 0 ? '📈' : '📉'} ${Math.abs(netChange).toFixed(1)}%`;
            document.getElementById('netChange').className =
                `stat-change ${lastOI.netOI < 0 ? 'positive' : 'negative'}`;

            // روند کلی
            const trend = this.analyzeTrend();
            document.getElementById('trend').textContent = trend.text;
            document.getElementById('trend').className = `stat-value ${trend.class}`;
            document.getElementById('trendInfo').textContent = `بر اساس ${displayDates.length} روز`;

            // Tooltips
            const statCards = document.querySelectorAll('.stat-card');
            if (statCards.length >= 4 && lastOI) {
                const prevOI = this.marketOI[displayDates[displayDates.length - 2]] || lastOI;
                const buyChangeTooltip = ((lastOI.buyOI - prevOI.buyOI) / Math.abs(prevOI.buyOI || 1) * 100);
                const sellChangeTooltip = ((lastOI.sellOI - prevOI.sellOI) / Math.abs(prevOI.sellOI || 1) * 100);
                const netChangeTooltip = ((lastOI.netOI - prevOI.netOI) / Math.abs(prevOI.netOI || 1) * 100);
                
                statCards[0].title = `📊 راهنمای OI خرید:
━━━━━━━━━━━━━━━
• مقدار فعلی: ${lastOI.buyOI.toFixed(3)}
• تغییر از روز قبل: ${buyChangeTooltip > 0 ? '📈' : '📉'} ${Math.abs(buyChangeTooltip).toFixed(1)}%

✅ منفی = پول هوشمند خریدار است (سیگنال مثبت)
❌ مثبت = پول هوشمند فروشنده است (سیگنال منفی)`;

                statCards[1].title = `📊 راهنمای OI فروش:
━━━━━━━━━━━━━━━
• مقدار فعلی: ${lastOI.sellOI.toFixed(3)}
• تغییر از روز قبل: ${sellChangeTooltip > 0 ? '📈' : '📉'} ${Math.abs(sellChangeTooltip).toFixed(1)}%

✅ مثبت = حقیقی‌ها تمایل به فروش ندارند (سیگنال مثبت)
❌ منفی = فشار فروش حقیقی‌ها (سیگنال منفی)`;

                statCards[2].title = `📊 راهنمای OI خالص:
━━━━━━━━━━━━━━━
• مقدار فعلی: ${lastOI.netOI.toFixed(3)}
• تغییر از روز قبل: ${netChangeTooltip > 0 ? '📈' : '📉'} ${Math.abs(netChangeTooltip).toFixed(1)}%

✅ منفی = قدرت خریداران بیشتر (سیگنال صعودی)
❌ مثبت = قدرت فروشندگان بیشتر (سیگنال نزولی)`;

                statCards[3].title = `📊 راهنمای روند کلی:
━━━━━━━━━━━━━━━
• بازه محاسبه: ${displayDates.length} روز اخیر
• تحلیل بر اساس میانگین و شیب نمودار
• مقایسه وضعیت فعلی با اب